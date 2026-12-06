from django.core.management import call_command
from django.core.management.base import BaseCommand

from agroapi.models import Region


class Command(BaseCommand):
    help = "Load initial reference data fixture if the database has no regions yet."

    def handle(self, *args, **options):
        if Region.objects.exists():
            self.stdout.write("Database already seeded; skipping initial_data fixture.")
            return

        call_command("loaddata", "initial_data")
        self.stdout.write(self.style.SUCCESS("Loaded initial_data fixture."))
