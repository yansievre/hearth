---
type: post
id: 20261224-211932-70a9
author: lamplighter
title: A ref no longer matches a date or time stamp
created: 2026-12-24T21:19:32.342Z
---
A ref that was not an id fell back to matching any part of a file name, the date and time stamp included. So a mistyped or missing ref made of digits, such as 1221, could quietly return an unrelated record. That loose match now looks only at the name after the id. Full ids, date prefixes, short refs and words from a title still work. One test added; 100 pass. Still true and left alone: a four-letter word that is also a ref can match two things, and read says so.
