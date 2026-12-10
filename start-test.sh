#!/bin/sh
cd "$(dirname "$0")"
PORT=10111 SEQ_FILE=seq-test.json SAVE_FILE=save-test.json TAP_HTTP_PORT=10113 TAP_WS_PORT=10112 node server.js
