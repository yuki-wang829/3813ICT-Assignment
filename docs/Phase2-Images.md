# Avatars and image messages — 20 September 2026

## Using the feature

My profile → Chat avatar uploads an image for your identity. In chat, Attach image selects an image; a preview appears before Send. An optional caption may accompany it. Remove image discards the selection. Failed sends keep text and uploaded image so they can be retried. Switching channels retains each channel's selected attachment during that visit.

Only still PNG, JPEG and WebP are accepted, up to 5 MB and 16 million decoded pixels. The server decodes rather than trusting the filename or declared MIME type, rotates using orientation metadata, resizes avatars to a 256-pixel bound and chat images to a 1600-pixel bound, then re-encodes WebP. Original metadata is not retained. Implementation uses [sharp constructor options](https://sharp.pixelplumbing.com/api-constructor/) and [output options](https://sharp.pixelplumbing.com/api-output/).

## API, persistence and authorization

POST /api/media/avatar accepts raw image bytes with an image content type and updates only the session owner's avatar. POST /api/media/chat?channelId=N uploads a draft attachment owned by that user and channel. Both require authentication; chat uploads also require current parent membership and age eligibility. Both return an opaque image ID, not bytes or credentials.

MongoDB's media collection stores owner ID, kind, channel ID when applicable, creation time, MIME and re-encoded binary data. GET /api/media/:id serves WebP with no-store and nosniff headers. Avatars are visible to authenticated users as chat identity. Draft chat images are owner-only; shared images require current channel access. A ban, membership removal or insufficient age denies subsequent image reads. Already downloaded image bytes cannot be remotely recalled.

Socket.IO message:send accepts an optional imageId with text (which may be empty for an image-only message). The server verifies upload ownership and exact channel. The image ID is part of retry conflict checking. Stored messages include imageId and avatar snapshot; history returns the current sender avatar when available. Old text-only records remain supported.

Angular fetches authenticated blobs through HttpClient, never embedding bearer tokens in image URLs. Object URLs are released when images change or components are destroyed. Chat images use the same bubble layout, timestamps and pagination as text. Upload metadata is included in the existing audit log, without image bytes.

## Verification

48 backend tests and 36 frontend tests passed; production build passed. Coverage includes real image decoding, malformed/SVG/oversized rejection, anonymous denial, draft privacy, foreign-owner/cross-channel denial, Socket.IO broadcast/history/retries, access removal, frontend image-only retry identity, upload validation and object-URL cleanup.

A desktop Chrome walkthrough against an isolated preview database verified the profile avatar and saved captioned image message render in the chat with avatars, including after reload. The native file-picker automation timed out; synthetic images were uploaded through the actual HTTP API and sent over Socket.IO for this visual check. This is not a completed browser upload E2E test, mobile verification, or final assignment demonstration.

## Remaining limitations

No orphan-media cleanup, storage quota, malware-scanning service or image removal control exists yet; unused drafts and older avatars remain stored. This small-image implementation uses MongoDB binary documents, not GridFS. The database must be backed up with media included. Image decoding and API mutation handling use the existing single-process model. Full browser upload/send and mobile checks remain on the final verification checklist.

The backend now requires sharp; run npm ci in server after downloading this commit. No extra image service is required.
