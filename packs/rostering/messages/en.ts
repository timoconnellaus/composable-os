// The Rostering pack's words: its screens as the Tradies designs draw them.
// Each word key its screens show, with the words its design gives it (the layer named by the key in
// design/apps/<product>.figcraft). Words with values name each one {name}, and t() fills them from
// the values given. Written from the design by stage 96 step 13; stage 94 makes this the words file
// its checks read.
export const WORDS: Record<string, string> = {
  "trade.roster.action.addShift": "Add a shift",
  "trade.roster.toast.shiftAdded": "Shift added for {name}",
  "trade.roster.toast.whenTold": "{when}. {person} is told.",
  "trade.roster.week.next": "Next week",
  "trade.roster.week.previous": "Previous week",
  "trade.roster.week.titlePhone": "Week of {weekStart}",
  "trade.teamHome.group.awayThisWeek": "Away this week",
  "trade.teamHome.group.timeOffToAnswer": "Time off to answer",
  "trade.teamHome.group.timesheetsToApprove": "Timesheets to approve",
  "trade.teamHome.tile.hoursLastWeek": "Hours last week",
  "trade.teamHome.tile.timeOffToAnswer": "Time off to answer",
  "trade.teamHome.tile.timesheetsToApprove": "Timesheets to approve",
  "trade.teamHome.tile.workingToday": "Working today",
  "trade.teamHome.title": "Home",
  "trade.teamSettings.addDuty": "Add a duty",
  "trade.teamSettings.group.duties": "Duties",
  "trade.teamSettings.section.pay": "Pay",
  "trade.teamSettings.section.roster": "Roster",
  "trade.teamSettings.section.timesheets": "Timesheets",
  "trade.teamSettings.setting.aFinishIsMarkedMissing.after": "after the shift ends.",
  "trade.teamSettings.setting.aFinishIsMarkedMissing.before": "A finish is marked missing",
  "trade.teamSettings.setting.aPayPeriodIs.after": "long.",
  "trade.teamSettings.setting.aPayPeriodIs.before": "A pay period is",
  "trade.teamSettings.setting.aPayPeriodIs.says": "Locked pay periods keep their dates.",
  "trade.teamSettings.setting.aShiftCanBeOffered.after": "before it starts.",
  "trade.teamSettings.setting.aShiftCanBeOffered.before": "A shift can be offered and taken until",
  "trade.teamSettings.setting.dutyShiftsAreMade.after": "ahead.",
  "trade.teamSettings.setting.dutyShiftsAreMade.before": "Duty shifts are made",
  "trade.teamSettings.setting.payForHourlyStaffCounts.before":
    "Pay for hourly staff counts approved timesheets from",
  "trade.teamSettings.setting.payForHourlyStaffCounts.says": "Before then, pay counts the roster.",
  "trade.teamSettings.setting.payPeriodsStartOn.after": "and every week after.",
  "trade.teamSettings.setting.payPeriodsStartOn.before": "Pay periods start on",
  "trade.teamSettings.setting.staffCanEnterTimeThey.after": "back.",
  "trade.teamSettings.setting.staffCanEnterTimeThey.before":
    "Staff can enter time they forgot up to",
  "trade.teamSettings.setting.staffRecordTheTimeThey.before":
    "Staff record the time they work in the app.",
  "trade.teamSettings.setting.timeWithin.after": "of the roster is approved on its own.",
  "trade.teamSettings.setting.timeWithin.before": "Time within",
  "trade.teamSettings.setting.warnAboutShiftsWithNobody.after": "ahead.",
  "trade.teamSettings.setting.warnAboutShiftsWithNobody.before":
    "Warn about shifts with nobody on them",
  "trade.teamSettings.title": "Team settings",
  "trade.time.group.asRostered": "As rostered",
  "trade.time.group.longerThanRostered": "Longer than rostered",
  "trade.time.group.shorterThanRostered": "Shorter than rostered",
  "trade.time.tile.hoursWorked": "Hours worked",
  "trade.time.tile.overtime": "Overtime",
  "trade.time.tile.payRun": "Pay run",
  "trade.time.tile.toApprove": "Timesheets to approve",
  "trade.timeOff.addTimeOff": "Add time off",
  "trade.timeOff.empty.action": "Add time off",
  "trade.timeOff.empty.title": "No time off asked for or booked",
  "trade.timeOff.group.comingUp": "Coming up",
  "trade.timeOff.group.recent": "In the last 30 days",
  "trade.timeOff.group.toAnswer": "To answer",
  "trade.timeOff.tile.awayThisWeek": "Away this week",
  "trade.timeOff.tile.christmasClose": "Christmas close",
  "trade.timeOff.tile.leaveOwed": "Annual leave owed",
  "trade.timeOff.tile.toAnswer": "To answer",
  "trade.timeOff.title": "Time off",
  "trade.timeOff.toast.added": "Time off added for {name}",
  "trade.timeOff.toast.whenTold": "{when}. {person} is told.",
};

/** The words for a key, with each {name} filled from the values given (nothing for a value not given). */
export function t(
  key: string,
  values?: Record<string, string | number | null | undefined>,
): string {
  const words = WORDS[key] ?? key;
  if (!values) return words;
  return words.replace(/\{([A-Za-z_]\w*)\}/g, (said, name: string) =>
    name in values ? String(values[name] ?? "") : said,
  );
}
