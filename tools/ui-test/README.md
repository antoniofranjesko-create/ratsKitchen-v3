# Browser tap test

Plays the real page as a person in headless Chrome against a local server, taps every button, card, stall and sheet, and reports any tap the server never acts on.

    cd tools/ui-test && npm i puppeteer-core
    RKDEBUG=1 PORT=3999 node ../../server.js &      # RKDEBUG logs every action received/rejected
    GAMES=1 SEED=1 node fuzz.js > out.json           # calm: waits for animations
    EAGER=1 GAMES=1 SEED=2 node fuzz.js > out.json   # impatient: taps during animations
    MOBILE=1 EAGER=1 GAMES=1 SEED=3 node fuzz.js     # phone screen, touch taps

`glitches` should be empty. Taps that open a neighbouring card in a big fanned hand are the test's aim, not a bug.
