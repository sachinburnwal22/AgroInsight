"use client";

import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import io, { Socket } from "socket.io-client";
import { useAuth } from "./AuthContext";
import axios from "axios";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { API_BASE_URL } from "@/lib/utils";
import InviteReviewModal from "@/components/market/InviteReviewModal";

interface Player {
  socketId: string;
  userId: number;
  username: string;
  x: number;
  z: number;
  rotationY: number;
  animation: 'idle' | 'walking';
}

interface ChatMessage {
  id: string;
  senderId: number;
  senderName: string;
  message: string;
  timestamp: string;
}

interface Invite {
  id: number;
  sender_id: number;
  receiver_id: number;
  status: string;
  sender: {
    id: number;
    name: string;
  };
}

interface MultiplayerContextType {
  socket: Socket | null;
  onlinePlayers: Player[];
  activeInvite: Invite | null;
  currentSession: any | null;
  chatMessages: ChatMessage[];
  lastInteraction: string | null;
  webrtcConnected: boolean;
  isMuted: boolean;
  sendInvite: (receiverId: number) => Promise<boolean>;
  respondToInvite: (inviteId: number, response: 'accepted' | 'rejected') => Promise<void>;
  sendMessage: (messageText: string) => void;
  emitMovement: (x: number, z: number, rotationY: number, animation: 'idle' | 'walking') => void;
  emitInteraction: (shopName: string) => void;
  leaveSession: () => Promise<void>;
  toggleMute: () => void;
  setOnlinePlayers: React.Dispatch<React.SetStateAction<Player[]>>;
}

const MultiplayerContext = createContext<MultiplayerContextType | undefined>(undefined);

export const MultiplayerProvider = ({ children }: { children: React.ReactNode }) => {
  const { user, token } = useAuth();
  const router = useRouter();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [onlinePlayers, setOnlinePlayers] = useState<Player[]>([]);
  const [activeInvite, setActiveInvite] = useState<Invite | null>(null);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [respondingInvite, setRespondingInvite] = useState(false);
  const [currentSession, setCurrentSession] = useState<any>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [lastInteraction, setLastInteraction] = useState<string | null>(null);
  
  // Voice call states
  const [webrtcConnected, setWebrtcConnected] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  // WebRTC references
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeRoomIdRef = useRef<string | null>(null);
  const iceCandidateQueueRef = useRef<RTCIceCandidateInit[]>([]);

  // Connect to Socket server when user logs in
  useEffect(() => {
    if (!user) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
      }
      return;
    }

    const socketUrl = (
      process.env.NEXT_PUBLIC_SOCKET_SERVER_URL || "http://localhost:3001"
    ).replace(/\/+$/, "");
    const newSocket = io(socketUrl, { autoConnect: true });

    newSocket.on("connect", () => {
      console.log("Socket client connected:", newSocket.id);
      newSocket.emit("register_user", { userId: user.id, username: user.name });
    });

    // Handle invitation received in real-time
    newSocket.on("invitation_received", (invite: Invite) => {
      if (invite.receiver_id === user.id) {
        setActiveInvite(invite);
        toast.info(`🌾 ${invite.sender.name} invited you to explore AgriMarket!`, {
          id: `invite-${invite.id}`,
          duration: 15000,
          action: {
            label: "Review",
            onClick: () => {
              setActiveInvite(invite);
              setIsReviewModalOpen(true);
            }
          }
        });
      }
    });

    // Handle invitation response (for host)
    newSocket.on("invitation_accepted_notify", ({ session }) => {
      setCurrentSession(session);
      toast.success("Invitation accepted! Redirecting to AgriMarket...");
      router.push(`/market?roomId=${session.room_id}`);
    });

    newSocket.on("invitation_rejected_notify", ({ senderName }) => {
      toast.error(`${senderName} rejected your invitation.`);
    });

    // Multiplayer room synchronization events
    newSocket.on("current_players", (players: Player[]) => {
      setOnlinePlayers(players);
      if (players.length > 0) {
        initiatePeerConnection(newSocket, activeRoomIdRef.current || "", players[0].socketId);
      }
    });

    newSocket.on("player_joined", (player: Player) => {
      setOnlinePlayers((prev) => {
        if (prev.some((p) => p.socketId === player.socketId)) return prev;
        return [...prev, player];
      });
      toast.info(`${player.username} entered the market.`);
      initiatePeerConnection(newSocket, activeRoomIdRef.current || "", player.socketId);
    });

    newSocket.on("player_moved", (movementData: { socketId: string; x: number; z: number; rotationY: number; animation: 'idle' | 'walking' }) => {
      setOnlinePlayers((prev) =>
        prev.map((p) =>
          p.socketId === movementData.socketId
            ? { ...p, x: movementData.x, z: movementData.z, rotationY: movementData.rotationY, animation: movementData.animation }
            : p
        )
      );
    });

    newSocket.on("player_left", ({ socketId }) => {
      setOnlinePlayers((prev) => {
        const leavingPlayer = prev.find((p) => p.socketId === socketId);
        if (leavingPlayer) {
          toast.info(`${leavingPlayer.username} left the session.`);
        }
        return prev.filter((p) => p.socketId !== socketId);
      });
    });

    // Message events
    newSocket.on("chat_message_received", (msg: ChatMessage) => {
      setChatMessages((prev) => [...prev, msg]);
    });

    // Interaction feedback events
    newSocket.on("player_interaction", ({ username, shopName }) => {
      setLastInteraction(`${username} opened ${shopName}`);
      setTimeout(() => setLastInteraction(null), 5000);
    });

    // WebRTC signaling relay events
    newSocket.on("webrtc_signal", async ({ signal, senderId }) => {
      try {
        if (signal.type === "offer") {
          await handleOfferReceived(newSocket, signal, senderId);
        } else if (signal.type === "answer") {
          await handleAnswerReceived(signal);
        } else if (signal.candidate) {
          await handleIceCandidateReceived(signal);
        }
      } catch (err) {
        console.warn("WebRTC Signaling Error", err);
      }
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [user]);

  // Fetch any pending invites on login / reload so missed socket events can still be reviewed
  useEffect(() => {
    if (!user || !token) return;
    let cancelled = false;
    axios
      .get(`${API_BASE_URL}/api/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((res) => {
        if (cancelled) return;
        const pending: Invite[] = res.data?.data || [];
        if (pending.length > 0) {
          const latest = pending[0];
          setActiveInvite((prev) => prev || latest);
          toast.info(`🌾 ${latest.sender?.name || "A farmer"} invited you to explore AgriMarket!`, {
            id: `invite-${latest.id}`,
            duration: 15000,
            action: {
              label: "Review",
              onClick: () => {
                setActiveInvite(latest);
                setIsReviewModalOpen(true);
              },
            },
          });
        }
      })
      .catch(() => {
        // Non-fatal: real-time socket invites still work
      });
    return () => {
      cancelled = true;
    };
  }, [user, token]);

  // Handle active room state based on URL parameters
  const searchParams = useSearchParams();
  const urlRoomId = searchParams.get("roomId");

  useEffect(() => {
    activeRoomIdRef.current = urlRoomId;
    if (!socket || !user || !urlRoomId) {
      if (currentSession && !urlRoomId) {
        // Exited session
        setCurrentSession(null);
        setOnlinePlayers([]);
        setChatMessages([]);
        closeWebRTC();
      }
      return;
    }

    // Join room session
    socket.emit("join_session", {
      roomId: urlRoomId,
      userId: user.id,
      username: user.name
    });

    setCurrentSession({
      room_id: urlRoomId,
      host_id: currentSession?.host_id,
      guest_id: currentSession?.guest_id || user.id
    });

    // Automatically trigger voice call setup
    setupVoiceCall(socket, urlRoomId);

    return () => {
      socket.emit("leave_session", { roomId: urlRoomId });
      closeWebRTC();
    };
  }, [socket, user, urlRoomId]);

  // Send an invitation
  const sendInvite = async (receiverId: number): Promise<boolean> => {
    if (!token) return false;
    try {
      const res = await axios.post(
        `${API_BASE_URL}/api/invite/send`,
        { receiver_id: receiverId },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (res.data.status === "success") {
        const invite = res.data.invite;
        // Notify user via socket if online
        if (socket && user) {
          socket.emit("send_invite", {
            inviteId: invite.id,
            senderId: user.id,
            senderName: user.name,
            receiverId: receiverId
          });
        }
        return true;
      }
    } catch (err) {
      toast.error("Failed to send invitation.");
    }
    return false;
  };

  // Respond to invitation (Accept / Reject)
  const respondToInvite = async (inviteId: number, response: 'accepted' | 'rejected') => {
    if (!token || respondingInvite) return;
    const senderId = activeInvite?.sender_id;
    setRespondingInvite(true);
    try {
      const res = await axios.post(
        `${API_BASE_URL}/api/invite/respond`,
        { invite_id: inviteId, response },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      setIsReviewModalOpen(false);
      setActiveInvite(null);
      toast.dismiss(`invite-${inviteId}`);

      const resolvedSenderId = senderId ?? res.data?.invite?.sender_id;

      if (res.data.status === "success") {
        if (response === "accepted") {
          const session = res.data.session;
          setCurrentSession(session);
          
          if (socket && resolvedSenderId) {
            socket.emit("respond_invite", {
              inviteId,
              response,
              senderId: resolvedSenderId,
              receiverId: user?.id,
              receiverName: user?.name,
              session
            });
          }

          toast.success("Joined market co-explore session!");
          router.push(`/market?roomId=${session.room_id}`);
        } else {
          if (socket && resolvedSenderId) {
            socket.emit("respond_invite", {
              inviteId,
              response,
              senderId: resolvedSenderId,
              receiverId: user?.id,
              receiverName: user?.name
            });
          }
          toast.info("Invitation rejected.");
        }
      }
    } catch (err) {
      toast.error("Failed to process invitation.");
    } finally {
      setRespondingInvite(false);
    }
  };

  // Send message
  const sendMessage = (messageText: string) => {
    if (!socket || !currentSession || !user) return;
    socket.emit("chat_message", {
      roomId: currentSession.room_id,
      senderId: user.id,
      senderName: user.name,
      message: messageText
    });
  };

  // Sync positions
  const emitMovement = (x: number, z: number, rotationY: number, animation: 'idle' | 'walking') => {
    if (!socket || !currentSession) return;
    socket.emit("player_move", {
      roomId: currentSession.room_id,
      x,
      z,
      rotationY,
      animation
    });
  };

  // Broadcast interaction
  const emitInteraction = (shopName: string) => {
    if (!socket || !currentSession || !user) return;
    socket.emit("interaction", {
      roomId: currentSession.room_id,
      username: user.name,
      shopName
    });
  };

  // Leave current session
  const leaveSession = async () => {
    if (!currentSession || !token) return;
    try {
      const roomId = currentSession.room_id;
      
      // Notify backend
      await axios.post(
        `${API_BASE_URL}/api/session/end`,
        { room_id: roomId },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      // Notify socket
      if (socket) {
        socket.emit("leave_session", { roomId });
      }

      closeWebRTC();
      setCurrentSession(null);
      setOnlinePlayers([]);
      setChatMessages([]);
      router.push("/market");
      toast.info("Co-explore session ended.");
    } catch (err) {
      console.error(err);
      router.push("/market");
    }
  };

  // -------------------------------------------------------------
  // WebRTC VOICE CALLING P2P PROTOCOL
  // -------------------------------------------------------------
  const getIceServers = (): RTCIceServer[] => {
    const servers: RTCIceServer[] = [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "stun:stun2.l.google.com:19302" }
    ];
    if (process.env.NEXT_PUBLIC_TURN_URL) {
      servers.push({
        urls: process.env.NEXT_PUBLIC_TURN_URL,
        username: process.env.NEXT_PUBLIC_TURN_USERNAME || undefined,
        credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL || undefined
      });
    }
    return servers;
  };

  const ensureRemoteAudioElement = () => {
    if (typeof document !== "undefined" && !remoteAudioRef.current) {
      const audio = document.createElement("audio");
      audio.autoplay = true;
      audio.setAttribute("playsinline", "true");
      audio.style.display = "none";
      document.body.appendChild(audio);
      remoteAudioRef.current = audio;
    }
  };

  const flushIceCandidateQueue = async (pc: RTCPeerConnection) => {
    const queued = iceCandidateQueueRef.current.splice(0);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.warn("Error flushing queued ICE candidate", err);
      }
    }
  };

  const createPeerConnection = (
    currentSocket: Socket,
    roomId: string,
    targetSocketId: string
  ): RTCPeerConnection => {
    ensureRemoteAudioElement();
    const pc = new RTCPeerConnection({ iceServers: getIceServers() });

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current!);
      });
    } else {
      // Allow receiving partner audio even if local microphone is unavailable
      pc.addTransceiver("audio", { direction: "recvonly" });
    }

    pc.ontrack = (event) => {
      console.log("WebRTC: Remote audio track received");
      ensureRemoteAudioElement();
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = event.streams[0] || new MediaStream([event.track]);
        remoteAudioRef.current.play().catch(() => {});
        setWebrtcConnected(true);
        toast.success("Voice connection established!");
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        currentSocket.emit("webrtc_signal", {
          roomId,
          targetId: targetSocketId,
          signal: { candidate: event.candidate },
          senderId: currentSocket.id || ""
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        setWebrtcConnected(true);
      } else if (
        pc.connectionState === "failed" ||
        pc.connectionState === "disconnected" ||
        pc.connectionState === "closed"
      ) {
        setWebrtcConnected(false);
        if (pc.connectionState === "failed" && peerConnectionRef.current === pc) {
          pc.close();
          peerConnectionRef.current = null;
        }
      }
    };

    return pc;
  };

  const setupVoiceCall = async (currentSocket: Socket, roomId: string) => {
    try {
      ensureRemoteAudioElement();

      // Pre-request microphone stream for early permission prompt
      if (!localStreamRef.current) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        localStreamRef.current = stream;
      }
    } catch (err) {
      console.warn("Microphone access denied or audio device not found. Falling back to text chat / listen-only.", err);
      toast.warning("Mic access unavailable. You can still listen and use text chat.");
    }
  };

  const initiatePeerConnection = async (currentSocket: Socket, roomId: string, peerSocketId: string) => {
    try {
      if (peerConnectionRef.current) return; // Already initialized

      // Determine who is caller (lexicographically smaller socket ID)
      const isCaller = (currentSocket.id || "") < peerSocketId;
      if (!isCaller) {
        console.log(`WebRTC: Acting as callee for ${peerSocketId}, waiting for offer...`);
        return;
      }

      console.log(`WebRTC: Initiating peer connection as caller with ${peerSocketId}`);

      if (!localStreamRef.current) {
        try {
          localStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        } catch (err) {
          console.warn("Could not acquire microphone stream, continuing listen-only", err);
        }
      }

      if (peerConnectionRef.current) return;

      const pc = createPeerConnection(currentSocket, roomId, peerSocketId);
      peerConnectionRef.current = pc;

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      currentSocket.emit("webrtc_signal", {
        roomId,
        targetId: peerSocketId,
        signal: pc.localDescription,
        senderId: currentSocket.id || ""
      });
    } catch (err) {
      console.warn("Failed to instantiate RTCPeerConnection", err);
    }
  };

  const handleOfferReceived = async (currentSocket: Socket, offer: any, senderId: string) => {
    try {
      if (peerConnectionRef.current) {
        if (peerConnectionRef.current.signalingState === "stable") return;
        peerConnectionRef.current.close();
        peerConnectionRef.current = null;
      }

      console.log(`WebRTC: Offer received from ${senderId}, acting as callee...`);

      if (!localStreamRef.current) {
        try {
          localStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        } catch (err) {
          console.warn("Could not acquire microphone stream on offer receipt, continuing listen-only", err);
        }
      }

      const roomId = activeRoomIdRef.current || "";
      const pc = createPeerConnection(currentSocket, roomId, senderId);
      peerConnectionRef.current = pc;

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      await flushIceCandidateQueue(pc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      currentSocket.emit("webrtc_signal", {
        roomId,
        targetId: senderId,
        signal: pc.localDescription,
        senderId: currentSocket.id || ""
      });
    } catch (err) {
      console.warn("Error handling offer", err);
    }
  };

  const handleAnswerReceived = async (answer: any) => {
    try {
      const pc = peerConnectionRef.current;
      if (pc && pc.signalingState === "have-local-offer") {
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
        await flushIceCandidateQueue(pc);
      }
    } catch (err) {
      console.warn("Error handling answer", err);
    }
  };

  const handleIceCandidateReceived = async (signal: any) => {
    try {
      const candidate = signal?.candidate;
      if (!candidate) return;
      const pc = peerConnectionRef.current;
      if (pc && pc.remoteDescription) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } else {
        iceCandidateQueueRef.current.push(candidate);
      }
    } catch (err) {
      console.warn("Error handling ice candidate", err);
    }
  };

  const toggleMute = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !track.enabled;
      });
      setIsMuted(!isMuted);
      if (!isMuted) {
        toast.info("Microphone muted.");
      } else {
        toast.info("Microphone unmuted.");
      }
    }
  };

  const closeWebRTC = () => {
    setWebrtcConnected(false);
    iceCandidateQueueRef.current = [];
    
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
  };

  return (
    <MultiplayerContext.Provider
      value={{
        socket,
        onlinePlayers,
        activeInvite,
        currentSession,
        chatMessages,
        lastInteraction,
        webrtcConnected,
        isMuted,
        sendInvite,
        respondToInvite,
        sendMessage,
        emitMovement,
        emitInteraction,
        leaveSession,
        toggleMute,
        setOnlinePlayers
      }}
    >
      {children}
      <InviteReviewModal
        invite={activeInvite}
        isOpen={isReviewModalOpen}
        isSubmitting={respondingInvite}
        onOpen={() => setIsReviewModalOpen(true)}
        onClose={() => setIsReviewModalOpen(false)}
        onAccept={(inviteId) => respondToInvite(inviteId, "accepted")}
        onReject={(inviteId) => respondToInvite(inviteId, "rejected")}
      />
    </MultiplayerContext.Provider>
  );
};

export const useMultiplayer = () => {
  const context = useContext(MultiplayerContext);
  if (context === undefined) {
    throw new Error("useMultiplayer must be used within a MultiplayerProvider");
  }
  return context;
};
