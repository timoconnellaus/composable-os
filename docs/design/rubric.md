# Design rubric

What the designer, the critic and the design check score a screen against. These lines ask whether
a screen is good. The rules they lean on (`docs/ui-rules.md`) and the standards
(`docs/screen-standards.md`) say what is required, and a screen must meet those as well.

Score each line **pass**, **weak** or **fail**, and point at the part of the screen.

1. **The job in two seconds.** Someone in the brief's moment can see what the screen is for, and
   what to do first, without reading. (U1, U12)
2. **One main action.** The thing the screen must make easy is the most prominent thing on it.
   Nothing competes with it. (U21)
3. **Hierarchy.** Size, weight, position and spacing say what matters most, then next. Squint at
   the screen: the order still reads.
4. **Only what this person needs, here.** Nothing from the data model or set-up shows on a
   day's-work screen. Rare things are one step away, not on every row. (U12, U14, U25)
5. **Every state is designed:** empty (it says what to do next), loading, one, many, long names, an
   error that says how to fix it, and no permission. (U7, U19)
6. **Plain words in the business's voice.** No machinery, and one word for one meaning. Labels say
   what a thing is to the person, not what it is in the database, and each is understood read
   alone. (U6, U13, U14, U38, U39, U40)
7. **Fits where it runs.** A phone screen works one-handed in the real moment of the brief: thumb
   reach, tap targets of at least 44 px, no sideways scroll. A desktop screen uses its width,
   rather than stretching a phone layout. (U9, U10)
8. **Fast for repeat work.** The tenth time is quicker than the first: good defaults, keyboard on
   desktop, no needless confirmations. (U20, U22, U24)
9. **Feels like the same app.** Same parts, spacing, type and patterns as its neighbours. The same
   action looks and sits the same everywhere. (U21, U37)
10. **Calm.** Few colours, few type sizes, enough space. Every element earns its place. Nothing is
    decoration.
11. **Would the owner show it to a client?** Compare it with the exemplars. If it looks like a
    generic admin table where the exemplars look designed, it fails this line.

The owner's design decisions (`decisions.md`) become new lines here once a reason has come up more
than once.
