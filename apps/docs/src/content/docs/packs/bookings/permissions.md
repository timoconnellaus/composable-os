---
title: "Bookings: permissions and roles"
sidebar:
  label: "Permissions and roles"
  order: 3
editUrl: false
---

A tool with no permission of its own is held by admins and members as any tool is (a viewer only when its risk is `read`). A permission a tool names is held by the roles that list it; a **restricted** one is held by admins and by a staff account an admin granted it, and by nobody else; a **grantable** one can be granted to a staff account one by one.

## Permissions its tools declare

| Permission | Tools | Restricted | Grantable | Roles holding it | What a grant gives |
| --- | --- | --- | --- | --- | --- |
| `bookings:timetable` | [streams](/packs/bookings/tools/#streams), [classAdd](/packs/bookings/tools/#classadd), [classOnce](/packs/bookings/tools/#classonce), [classMove](/packs/bookings/tools/#classmove), [classTimes](/packs/bookings/tools/#classtimes), [closeGym](/packs/bookings/tools/#closegym), [openGym](/packs/bookings/tools/#opengym), [classCoachAdd](/packs/bookings/tools/#classcoachadd), [classCoachRemove](/packs/bookings/tools/#classcoachremove), [roomSetup](/packs/bookings/tools/#roomsetup), [roomSave](/packs/bookings/tools/#roomsave) |   |   |   |   |
| `bookings:desk` | [findPeople](/packs/bookings/tools/#findpeople), [bookFor](/packs/bookings/tools/#bookfor), [cancelFor](/packs/bookings/tools/#cancelfor), [returnUse](/packs/bookings/tools/#returnuse), [missed](/packs/bookings/tools/#missed), [letOff](/packs/bookings/tools/#letoff), [day](/packs/bookings/tools/#day), [dayLocations](/packs/bookings/tools/#daylocations), [classList](/packs/bookings/tools/#classlist), [offerPlace](/packs/bookings/tools/#offerplace), [moveUpWaitlist](/packs/bookings/tools/#moveupwaitlist), [letBackIn](/packs/bookings/tools/#letbackin), [stoppedComing](/packs/bookings/tools/#stoppedcoming), [stoppedDone](/packs/bookings/tools/#stoppeddone), [nextClasses](/packs/bookings/tools/#nextclasses), [move](/packs/bookings/tools/#move), [bookAppointment](/packs/bookings/tools/#bookappointment), [moveAppointment](/packs/bookings/tools/#moveappointment), [cancelAppointment](/packs/bookings/tools/#cancelappointment), [markAppointment](/packs/bookings/tools/#markappointment), [excuseAppointment](/packs/bookings/tools/#excuseappointment), [staffMemberDay](/packs/bookings/tools/#staffmemberday), [weeklyTimesFor](/packs/bookings/tools/#weeklytimesfor), [weeklyTimeStop](/packs/bookings/tools/#weeklytimestop), [personCoach](/packs/bookings/tools/#personcoach), [personCoachSave](/packs/bookings/tools/#personcoachsave), [oneToOnePaid](/packs/bookings/tools/#onetoonepaid), [whatToBring](/packs/bookings/tools/#whattobring), [changeGear](/packs/bookings/tools/#changegear), [gearPaid](/packs/bookings/tools/#gearpaid), [placeAsks](/packs/bookings/tools/#placeasks), [answerPlace](/packs/bookings/tools/#answerplace), [roomDay](/packs/bookings/tools/#roomday), [roomSlots](/packs/bookings/tools/#roomslots), [roomFor](/packs/bookings/tools/#roomfor), [roomMoveFor](/packs/bookings/tools/#roommovefor), [roomCancelFor](/packs/bookings/tools/#roomcancelfor), [roomPaid](/packs/bookings/tools/#roompaid), [roomBlock](/packs/bookings/tools/#roomblock), [roomUnblock](/packs/bookings/tools/#roomunblock), [repeatsFor](/packs/bookings/tools/#repeatsfor), [repeatSetFor](/packs/bookings/tools/#repeatsetfor), [repeatStopFor](/packs/bookings/tools/#repeatstopfor), [makeUpsFor](/packs/bookings/tools/#makeupsfor), [makeUpGive](/packs/bookings/tools/#makeupgive), [makeUpTakeOff](/packs/bookings/tools/#makeuptakeoff) |   | yes |   | Front desk: find people; book, cancel and move classes and one-to-one sessions for anyone; give a use back; mark sessions; see any day's classes and lists and every staff member's day with its clients. For a staff member who also works the desk. |
| `bookings:staffmember` | [findPeople](/packs/bookings/tools/#findpeople), [bookFor](/packs/bookings/tools/#bookfor), [day](/packs/bookings/tools/#day), [dayLocations](/packs/bookings/tools/#daylocations), [roster](/packs/bookings/tools/#roster), [careOf](/packs/bookings/tools/#careof), [markAttended](/packs/bookings/tools/#markattended), [undoAttended](/packs/bookings/tools/#undoattended), [markNoShow](/packs/bookings/tools/#marknoshow), [markAll](/packs/bookings/tools/#markall), [letBackIn](/packs/bookings/tools/#letbackin), [setGroup](/packs/bookings/tools/#setgroup), [coachOneToOnes](/packs/bookings/tools/#coachonetoones), [coachOneToOne](/packs/bookings/tools/#coachonetoone), [coachMark](/packs/bookings/tools/#coachmark), [coachTimes](/packs/bookings/tools/#coachtimes), [coachBookNext](/packs/bookings/tools/#coachbooknext), [coachHoldWeekly](/packs/bookings/tools/#coachholdweekly), [coachWeeklyTimes](/packs/bookings/tools/#coachweeklytimes), [coachStopWeekly](/packs/bookings/tools/#coachstopweekly), [coachReviews](/packs/bookings/tools/#coachreviews), [myCoachPage](/packs/bookings/tools/#mycoachpage), [myCoachPageSave](/packs/bookings/tools/#mycoachpagesave), [whatToBring](/packs/bookings/tools/#whattobring), [changeGear](/packs/bookings/tools/#changegear) |   |   | `bookings.staffmember` |   |
| `bookings:cancelClasses` | [smallClasses](/packs/bookings/tools/#smallclasses), [keepClass](/packs/bookings/tools/#keepclass), [cancelClass](/packs/bookings/tools/#cancelclass) |   |   |   |   |
| `bookings:appointments` | [bookAppointment](/packs/bookings/tools/#bookappointment), [moveAppointment](/packs/bookings/tools/#moveappointment), [cancelAppointment](/packs/bookings/tools/#cancelappointment), [cancelAppointmentByUs](/packs/bookings/tools/#cancelappointmentbyus), [freeSessionTakeOff](/packs/bookings/tools/#freesessiontakeoff), [markAppointment](/packs/bookings/tools/#markappointment), [excuseAppointment](/packs/bookings/tools/#excuseappointment), [reassignAppointment](/packs/bookings/tools/#reassignappointment), [staffMemberDay](/packs/bookings/tools/#staffmemberday), [weeklyTimesFor](/packs/bookings/tools/#weeklytimesfor), [weeklyTimeStop](/packs/bookings/tools/#weeklytimestop), [coverNeeded](/packs/bookings/tools/#coverneeded), [coverBookings](/packs/bookings/tools/#coverbookings), [coverSave](/packs/bookings/tools/#coversave), [coachAsks](/packs/bookings/tools/#coachasks), [answerCoachAsk](/packs/bookings/tools/#answercoachask), [personCoach](/packs/bookings/tools/#personcoach), [personCoachSave](/packs/bookings/tools/#personcoachsave), [oneToOnePaid](/packs/bookings/tools/#onetoonepaid), [oneToOneSetup](/packs/bookings/tools/#onetoonesetup), [oneToOneSave](/packs/bookings/tools/#onetoonesave) |   | yes |   | Appointments: book one-to-one sessions for clients, move, cancel and mark them, give a session back, give a session to another staff member, and see any staff member's day. For a staff member who manages the others' sessions. |
| `bookings:gear` | [gearSave](/packs/bookings/tools/#gearsave) |   |   |   |   |
| `bookings:screen` | [screenClasses](/packs/bookings/tools/#screenclasses) |   |   |   |   |

## Roles

### Staff member (`bookings.staffmember`)

Classes: sees the timetable and each class's list, books someone in, finds anyone by name with what they hold and their bookings, and ticks who came on today's classes (or marks who did not); no cancelling, moving or money.

|  |  |
| --- | --- |
| Permissions | `bookings:staffmember` |
| Reads | `bookings.class` |
| Only today's | `bookings.class`, `bookings.booking`, `bookings.appointment` |

## Who may call, beyond permissions

| Tool | A person only | A person approves | Every staff account | Core permission |
| --- | --- | --- | --- | --- |
| [classMove](/packs/bookings/tools/#classmove) |   | yes |   |   |
| [classTimes](/packs/bookings/tools/#classtimes) |   | yes |   |   |
| [closeGym](/packs/bookings/tools/#closegym) |   | yes |   |   |
| [openGym](/packs/bookings/tools/#opengym) |   | yes |   |   |
| [returnUse](/packs/bookings/tools/#returnuse) | yes |   |   |   |
| [letOff](/packs/bookings/tools/#letoff) | yes |   |   |   |
| [keepClass](/packs/bookings/tools/#keepclass) |   | yes |   |   |
| [classCoachAdd](/packs/bookings/tools/#classcoachadd) |   | yes |   |   |
| [classCoachRemove](/packs/bookings/tools/#classcoachremove) |   | yes |   |   |
| [cancelClass](/packs/bookings/tools/#cancelclass) |   | yes |   |   |
| [cancelAppointmentByUs](/packs/bookings/tools/#cancelappointmentbyus) |   | yes |   |   |
| [freeSessionTakeOff](/packs/bookings/tools/#freesessiontakeoff) | yes |   |   |   |
| [excuseAppointment](/packs/bookings/tools/#excuseappointment) | yes |   |   |   |
| [reassignAppointment](/packs/bookings/tools/#reassignappointment) |   | yes |   |   |
| [coverNeeded](/packs/bookings/tools/#coverneeded) | yes |   |   |   |
| [coverSave](/packs/bookings/tools/#coversave) |   | yes |   |   |
| [oneToOneSave](/packs/bookings/tools/#onetoonesave) | yes |   |   |   |
| [coachWordsCheck](/packs/bookings/tools/#coachwordscheck) |   | yes |   |   |
| [gearSave](/packs/bookings/tools/#gearsave) | yes |   |   |   |
| [roomBlock](/packs/bookings/tools/#roomblock) |   | yes |   |   |
| [roomSave](/packs/bookings/tools/#roomsave) | yes |   |   |   |
| [makeUpGive](/packs/bookings/tools/#makeupgive) | yes |   |   |   |
| [makeUpTakeOff](/packs/bookings/tools/#makeuptakeoff) | yes |   |   |   |
