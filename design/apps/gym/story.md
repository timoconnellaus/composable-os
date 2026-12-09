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

## For the check

```json
{
  "today": "Tue 8 Dec",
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
    "Dana Whitlock"
  ],
  "not": [
    "Sarah Simmons"
  ],
  "cutLists": []
}
```
