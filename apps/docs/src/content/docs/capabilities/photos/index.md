---
title: "Members' photos"
description: "Pictures and private files a member adds from their phone, who may see each one, and taking one down."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

Pictures and private files a member adds from their phone, who may see each one, and taking one down.


## What it is for

A member adds a photo from their phone: to a post the other members read, to a chat, as a letter for
the staff, or of themselves. This is the one door for all of them. It decides what may be sent, what
is kept of it, and who is shown it, so each pack that takes a photo does not decide again.

It holds no screen of its own. A pack declares a field that takes a member's file, and the app uses
the phone parts.

## Concepts

- **Shared**: a photo on something other members read. Whoever may read the record now sees it.
- **Private**: a photo or a PDF for the staff, such as a doctor's letter. The person it belongs to
  sees it, with their parent or guardian, and the staff who hold the permission its field names.
  Each time it is opened is recorded.
- **Profile picture**: a square photo of the person, seen by them, their parent or guardian, and
  staff. Other members do not see it.
- **Taken down**: a shared photo hidden from everyone because somebody asked. Staff check it, then
  put it back or remove it.
- **Address**: where the app draws a photo from. It is made for one signed-in person, lasts five
  minutes, and works only with their session.

## How the pieces fit

- A pack's field of type `file` declares `members: "shared"`, or `members: "private"` with
  `readers`, one of the pack's `restricted` permissions. The contract refuses a private field that
  anybody else could read, and any member's file in `public.read`.
- `POST /api/v1/photos?use=` asks `photo.checkUpload` before it reads the body, then `photo.upload`
  makes the picture again from its pixels in two sizes, with nothing in them but the picture, and
  answers an id. The id is written in the record's field within a day, or the file is deleted.
- `photo.open` answers addresses for the files the caller may see now. The route checks the address
  and the session, and `photo.serve` reads the record again each time.
- `core_member_file` holds the rows; the pictures are in the client's bucket under `photos/`.
- `packages/pictures` makes the pictures in a thread of its own.
- The entry `createPhotoUpload` and `createPhotosHooks` of `@composable-os/client` send and show
  them, and the `native-photos` block draws them. The app opens the camera and the phone's photos,
  with the block's `device.ts` or its own.

## Main flows

- **A photo on a post.** The member presses Add a photo, takes one or chooses one, and sees how much
  has gone. With no signal it stays there with Try again. The post is then saved with the photo's
  id, and whoever may read the post sees it.
- **A letter for the staff.** The member takes a photo of it or chooses a file. It is on their own
  record. A coach the business has not named cannot open it.
- **"I'm in this photo, take it down."** Anybody who can see a shared photo can ask. It is hidden
  from everyone at once, for addresses already given too, and the staff who hold `photos:check` are
  told. If they put it back, asking again lists it for them and does not hide it.
- **Deleting.** Deleting the post, the person or the photo deletes both sizes. A post in the Trash
  stops showing its photo at once, and the photo is deleted a day later.

## Limits

- A photo is a JPEG, PNG, HEIC or WebP of at most 15 MB. A PDF is at most 10 MB and only private.
- An account has one picture made at a time. A member may try 60 a day, refused ones counted.
- A member sends 30 a day and keeps 500 MB. The business's total is under its storage limit
  (Settings → Your business → Notes), with the files on notes.
- Children's accounts may not share photos until an admin turns it on (`photo.settings.set`). It is
  off, with a warning that a lawyer should look first. A child's private files and profile picture
  work without it.
- A photo of a card sent as proof ([Who can have it](/capabilities/who-can-have-it/)) is private too, and
  is deleted as soon as staff answer.

## What is built

The upload, the two sizes, the addresses, taking down, putting back and removing, profile pictures,
the limits, the children's switch and the phone parts. The Community pack's screens show the photos
to check (under To check) and the children's switch (in its settings). What other members see of a
person comes with "What others see".


## Reference

Generated from the code:

- [Operations](/capabilities/photos/operations/)
- [Permissions](/capabilities/photos/permissions/)
- [Behaviours](/capabilities/photos/behaviours/)
- [Screens](/capabilities/photos/screens/)
- [Decisions](/capabilities/photos/decisions/)

The specification is stage 150's, [150-members-photos.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/150-members-photos.md).

This page is [photos/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packages/core/src/photos/docs/overview.md), written by hand beside the code.
