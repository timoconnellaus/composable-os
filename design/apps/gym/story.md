# The gym's sample story

Every screen in `design/apps/gym.figcraft` shows this one gym at this time. A screen that needs a
new person, class or number adds it here first. `node design/check.mjs` reads the block at the end
and checks the screens against it.

## The gym and the time

Ghetto Movement. **Today is Tue 8 Dec 2026, and it is 2:15 pm.** 34 classes this week, 9 done. 7
today, 3 done.

Coaches: Tess Walker, Kai Mercer, Rosa Delgado.

## The member

The member's app and the website are Nina Kowalski's. Her membership is The Athlete.

- Booked: Handstands, today 5:30 pm with Kai Mercer. She booked on Mon 7 Dec.
- 2nd on the waitlist: Bodyweight, Wed 9 Dec, 5:30 pm with Tess Walker. She joined today at 7:02 am.
- Booked: Bodyweight, Thu 10 Dec, 6:00 am with Kai Mercer.

## Wednesday's 5:30 pm Bodyweight

Full: 14 booked, 2 waiting. Priya Raman is 1st (The Master, joined Mon 7 Dec, 7:15 pm). Nina
Kowalski is 2nd.

Each flow starts from that class and shows one thing happening to it:

| Flow | What happens | Staff see | Nina sees |
| --- | --- | --- | --- |
| A place comes free | At 2:12 pm the front desk cancels Kirra Thompson's place, in time. | Priya Raman has the place. Full, 1 waiting. | She is 1st. At 3:10 pm a second place frees and she is booked. Her phone says 3:12. |
| The gym cancels the class | Tess is unwell and no coach can cover. | 16 people are told: 14 booked, 2 waiting. | The class is cancelled, with the reason. Her phone says 2:40. |
| Someone is added | Sofia Bianchi is booked into the full class. | She joins the waitlist, 3rd. | Nothing changes. |
| Joining the waitlist | Earlier, at 7:02 am, with 1 waiting. | | The row reads "Full · 1 waiting" until she joins. |

Today's Handstands: Imogen Brandt cancels after 1:30 pm, which is late.

## The door, at 5:21 pm

Check-in for today's 5:30 pm Handstands opened at 4:30 pm. Aroha Ngata (5:14), Mei-Ling Zhou (5:17),
Tom Ferreira (5:20) and Nina Kowalski (5:21) are in: 4 of 8. Elena Marchetti-Fitzgerald came for open
gym at 4:52 pm and Farid Haddad for the 4:30 pm SPT at 4:24 pm.

Two were sent to the desk: Sofia Bianchi (The Athlete, not booked into a class today, 5:19 pm) and
Hamish Doyle (The Master, membership paused until Mon 14 Dec, 5:16 pm). Dana Whitlock is on the desk.
Nina's code is 482 915. Nora Lindqvist (The Mover) appears when the desk searches "no".

## Memberships, this week

Every membership is paid weekly on a Monday. On Mon 7 Dec, 148 payments were due: 146 paid, 2 failed.

- Callum Reid (The Athlete, $65 a week, since Mon 3 Aug): card declined, tried twice, next try Thu 10
  Dec. He can come in until Wed 6 Jan.
- Farid Haddad (The Master, $99): his bank asked him to confirm; the link was sent.
- Nora Lindqvist: sent the link to join The Mover ($45) on Mon 7 Dec; not paid.
- Dimitra Papadakis (The Mover, since Mon 2 Mar) gave 4 weeks' notice today: last day Tue 5 Jan.
- Lachlan O'Brien (The Athlete) gave notice Mon 23 Nov: last day Mon 21 Dec.
- Hamish Doyle (The Master) is paused from Mon 30 Nov, back Mon 14 Dec.
- Imogen Brandt (The Mover) is the member staff pause: Mon 14 Dec to Mon 11 Jan.

Nina Kowalski pays $65 a week by Visa ending 4242, since Mon 3 Aug. Next payment Mon 14 Dec. Her
screens show each thing she could do from there: a failed payment, a pause, and a cancel.

## Training, Tuesday 8 December

Nina Kowalski is on "Lower strength, 12 weeks" from her coach Tess Walker, week 6: Mon lower
strength and handstand line, Wed pull and push, Fri full body and skill. She missed Monday and does
it today at 2:15 pm: 7 exercises, 22 sets. Back squat is 4 × 5 @ 67.5 kg (last time 65 kg), rest
2:30. Set 3 went 4 reps at RPE 8. Chest-to-wall handstand is 3 × 30 s (last time 28, 30, 24 s; today
32 s, her longest). She finishes 19 of 22 sets in 43 min. At 5:30 pm she is booked into Handstands
with Kai Mercer, week 6 of term 4, level 2. She has done 14 sessions since Mon 3 Aug and skipped
one (Fri 27 Nov, sore wrist). On Mon 30 Nov set 4 of back squat was logged as 3 reps; she corrects
it to 4.

## The clock

Every phone says 2:15, the story's now, except a screen that shows a later or earlier moment. Those
are listed in the block below ("scenes", by screen or by page) and nowhere else: the waitlist joined
at 7:02 am, the place that came free at 3:12 pm, the class cancelled at 2:40 pm, the door at 5:21 pm,
and the training session as it goes: logging back squat at 2:24, the rest after set 3 at 2:27, the
handstand holds at 2:41, finishing at 2:58.

## For the check

```json
{
  "today": "Tue 8 Dec",
  "now": "2:15",
  "scenes": {
    "Front desk and the door": "5:21",
    "A full class, join the waitlist": "7:02",
    "A place came free": "3:12",
    "A class cancelled by the gym": "2:40",
    "Logging sets": "2:24",
    "Rest timer": "2:27",
    "Change a set": "2:27",
    "Logging, no signal": "2:27",
    "A set did not save": "2:27",
    "A timed set": "2:41",
    "A timed set, get ready": "2:41",
    "A timed set, running": "2:41",
    "Finishing with sets not done": "2:58",
    "Session done": "2:58"
  },
  "people": [
    "Tess Walker",
    "Kai Mercer",
    "Rosa Delgado",
    "Nina Kowalski",
    "Priya Raman",
    "Kirra Thompson",
    "Sofia Bianchi",
    "Sofia Rossi",
    "Imogen Brandt",
    "Jarrah Simmons",
    "Aroha Ngata",
    "Callum Reid",
    "Ling Zhou",
    "Noah Petrovic",
    "Ben Castellano",
    "Dimitra Papadakis",
    "Elena Marchetti",
    "Farid Haddad",
    "Georgia Whitlam",
    "Hamish Doyle",
    "Lachlan O'Brien",
    "Tom Ferreira",
    "Dana Whitlock",
    "Nora Lindqvist"
  ],
  "not": [
    "Sarah Simmons"
  ],
  "cutLists": []
}
```
