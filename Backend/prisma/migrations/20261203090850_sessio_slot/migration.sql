-- CreateIndex
CREATE INDEX "Session_subVenueId_startDateTime_endDateTime_idx" ON "Session"("subVenueId", "startDateTime", "endDateTime");
