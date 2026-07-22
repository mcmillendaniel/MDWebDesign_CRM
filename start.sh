#!/bin/bash
# Double-clickable launcher: boots the API server + frontend, opens the browser.
cd "$(dirname "$0")"
( sleep 3 && open "http://localhost:5173" 2>/dev/null || xdg-open "http://localhost:5173" 2>/dev/null ) &
npm run dev
