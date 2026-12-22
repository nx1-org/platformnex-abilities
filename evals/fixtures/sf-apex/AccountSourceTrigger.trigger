// Synthetic fixture with deliberate problems, for review and test evals.
trigger AccountSourceTrigger on Account (before insert, before update) {
    AccountSourceService.stampSource(Trigger.new);
}
