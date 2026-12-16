---
"@domandigital/craft": minor
---

`@domandigital/craft/enquiry`: `buildEnquiryRoutes(contact, typed, options)` returns the tap-to-call, WhatsApp and started-email links a failed enquiry form shows, in that order, leaving out any route the business does not publish. `includeMessage: false` keeps the visitor's free text out of the started messages on a form that can hold health details. Malformed links from a facts file throw (DOM-19371).
