"use client";

import React from "react";
import { ShoppingBag, Check, X, Loader2, Users } from "lucide-react";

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

interface InviteReviewModalProps {
  invite: Invite | null;
  isOpen: boolean;
  isSubmitting: boolean;
  onOpen: () => void;
  onClose: () => void;
  onAccept: (inviteId: number) => void;
  onReject: (inviteId: number) => void;
}

export default function InviteReviewModal({
  invite,
  isOpen,
  isSubmitting,
  onOpen,
  onClose,
  onAccept,
  onReject,
}: InviteReviewModalProps) {
  if (!invite) return null;

  return (
    <>
      {/* Persistent floating pill if modal is closed while invite is still pending */}
      {!isOpen && (
        <button
          type="button"
          onClick={onOpen}
          className="fixed bottom-6 right-6 z-[10040] pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-[#0f1f18]/95 border border-emerald-500/40 text-white shadow-[0_10px_30px_rgba(0,0,0,0.45)] hover:border-emerald-400 hover:bg-[#132920] transition-all cursor-pointer"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-xs font-semibold">
            {invite.sender?.name || "A farmer"} invited you to AgriMarket
          </span>
          <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-black text-[11px] font-bold">
            Review
          </span>
        </button>
      )}

      {/* Invitation Review Modal */}
      {isOpen && (
        <div
          className="fixed inset-0 z-[10050] pointer-events-auto flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => {
            if (!isSubmitting) onClose();
          }}
        >
          <div
            className="relative w-full max-w-md rounded-2xl bg-[#0d1914] border border-emerald-500/30 p-6 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              aria-label="Close invitation review"
              className="absolute top-4 right-4 p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-emerald-400 font-semibold">
                  AgriMarket Co-Explore Invite
                </p>
                <h2 className="text-lg font-bold text-white">
                  Explore AgriMarket Together
                </h2>
              </div>
            </div>

            <div className="rounded-xl bg-white/5 border border-white/10 p-4 mb-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-500/40 to-teal-500/40 border border-white/15 flex items-center justify-center font-bold text-white">
                  {(invite.sender?.name || "F").charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">
                    {invite.sender?.name || "A community member"}
                  </p>
                  <p className="text-xs text-white/70 flex items-center gap-1 mt-0.5">
                    <Users className="w-3.5 h-3.5 text-emerald-400" />
                    Invited you to visit the 3D AgriMarket simultaneously
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => onReject(invite.id)}
                className="flex-1 py-2.5 px-4 rounded-xl border border-white/15 bg-white/5 hover:bg-red-500/15 hover:border-red-500/40 text-sm font-semibold text-white/90 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
                Decline
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => onAccept(invite.id)}
                className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-sm font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                Accept & Visit Market
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
