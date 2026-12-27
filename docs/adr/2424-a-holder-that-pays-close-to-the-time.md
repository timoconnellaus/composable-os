# ADR 2424: A holder that pays only close to the time

Status: accepted, 2026-12-26 (stage 182). Builds on
[ADR 0493](0493-the-allowance-behaviour.md).

## Context

Some gyms let a make-up into a class only when places are left over: from so many hours before it starts.

## Decision

A holder may name a number field, `within`, in hours: it pays only for something that starts within that many
hours of now. Empty, any time. The refusal is `too_early`. It is copied onto each make-up when it is
given, so a later change of the setting does not take away what someone was told.

It is not the booking window (ADR 2130), which says when anybody may book, whatever pays.
