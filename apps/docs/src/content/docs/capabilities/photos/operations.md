---
title: "Members' photos: operations"
sidebar:
  label: "Operations"
  order: 1
editUrl: false
---

The core operations that are this capability's (named `photo.`). Each links to its full reference, with its input and output.

| Operation | What it does | Audiences | Risk | Permission |
| --- | --- | --- | --- | --- |
| [`photo.checkUpload`](/reference/operations/photo/#photocheckupload) | Whether a photo or private file of this size may be added now: whose it is, whether you may share pictures, 30 a day and 500 MB for each customer, and the business's storage. The upload route asks it before reading the file. Read-only. | `staff`, `customer` | `read` | `records:read` |
| [`photo.upload`](/reference/operations/photo/#photoupload) | Add a photo from a phone (JPEG, PNG, WebP or HEIC, at most 15 MB) or, for a private file, a PDF (at most 10 MB). A photo is made again in two sizes from its pixels, so the place, the camera and everything else in it are gone before it is kept. A shared or private one waits for the record whose file field is then set to its id, and is deleted if nothing takes it within a day; a profile picture takes the place of the last one at once. The file comes from the upload route (POST /api/v1/photos), not from this input. A person only. | `staff`, `customer` | `write` | `records:write` |
| [`photo.open`](/reference/operations/photo/#photoopen) | The addresses of photos and private files you may see now (at most 50): for you alone, and only for a few minutes. One you may not see, one taken down and one that does not exist are left out, all the same. Read-only. | `staff`, `customer` | `read` | `records:read` |
| [`photo.serve`](/reference/operations/photo/#photoserve) | Whether you may be sent one photo or private file now, from an address photo.open gave you: the address is yours and has not lapsed, and you may still see the record it is on. Anything else is not found. Every opening of a private file is recorded. The photo route (`/api/v1/photos/<id>`) streams it. Read-only. | `staff`, `customer` | `read` | `records:read` |
| [`photo.delete`](/reference/operations/photo/#photodelete) | Delete one of your own photos or private files for good, both its sizes, wherever you added it. What it was on stays, without it. Returns its id. | `customer` | `write` | `records:write` |
| [`photo.takeDown`](/reference/operations/photo/#phototakedown) | Say you are in a shared photo you can see and want it taken down. It is hidden from everyone at once, addresses already given out included, and staff are asked to check it. If staff have already checked it and put it back, it is listed to be checked again and stays up until they have. Nobody is told who asked, but the staff who check it. | `staff`, `customer` | `write` | `records:read` |
| [`photo.toCheck`](/reference/operations/photo/#phototocheck) | The photos someone in them asked to be taken down and nobody has checked yet, the oldest first (at most 50): which record each is on, who added it, when and by whom it was asked, whether it is hidden, and addresses to look at it by. Read-only. | `staff` | `read` | `photos:check` |
| [`photo.putBack`](/reference/operations/photo/#photoputback) | Show a photo again that someone asked to be taken down, once you have looked at it. A later ask is listed to be checked but no longer hides it. A person only. Returns its id. | `staff` | `write` | `photos:check` |
| [`photo.remove`](/reference/operations/photo/#photoremove) | Delete a shared photo for good, both its sizes: one someone asked to be taken down, or any other that should not be there. What it was on stays, without it. It does not go to the Trash. A person only. Returns its id. | `staff` | `destructive` | `photos:check` |
| [`photo.profile.get`](/reference/operations/photo/#photoprofileget) | The profile pictures of these people (at most 50), as addresses for you alone: your own and a linked child's, or, for staff, anyone's they may read. Someone with none, or whose picture you may not see, is left out. Without people, your own. Read-only. | `staff`, `customer` | `read` | `records:read` |
| [`photo.profile.remove`](/reference/operations/photo/#photoprofileremove) | Delete a profile picture for good, both its sizes: your own or a linked child's, or, for staff, one of a person they may read. Returns whose it was. | `staff`, `customer` | `write` | `records:write` |
| [`photo.settings.get`](/reference/operations/photo/#photosettingsget) | Whether children's accounts may share photos (off until a person turns it on), and the warning shown beside the switch. Read-only. | `staff` | `read` | `settings:manage` |
| [`photo.settings.set`](/reference/operations/photo/#photosettingsset) | Turn on or off whether children's accounts may share photos in posts and chats. Off until a human admin turns it on: ask a lawyer first. A child's private files and profile picture, which only their parent and staff see, are not changed by it. | `staff` | `write` | `settings:manage` |
