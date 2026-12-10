# Gather - Event Management

Create events, register in one tap and carry your ticket as a QR code.

**Live site:** https://babatundeawo.github.io/event-management/

## Features
- Sign up, log in and log out
- Browse events with search, category, price and Upcoming/Past filters
- Create events with name, description, category, date, time, venue, city, capacity and price
- Register and cancel, with duplicate registrations and overbooking blocked
- QR code ticket with a ticket number, and an Email my ticket button
- Organiser view with attendee list, CSV export and event deletion
- A shareable link for every event, with WhatsApp and Copy link buttons
- Add to Google Calendar button on every event
- Installable on phones

## Tech stack
Vite, vanilla JavaScript, Firebase Authentication and Firestore (Spark plan), `qrcode`, GitHub Actions and GitHub Pages.

## Project structure
```
src/            app code and styles
public/         icon, manifest, service worker
firestore.rules database security rules
docs/           setup guide
.github/        deployment workflow
```

Setup instructions: [docs/FIREBASE_SETUP.md](docs/FIREBASE_SETUP.md)
