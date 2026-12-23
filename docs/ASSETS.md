# Assets

All pictures, music and effects were made for this project in code. No third-party art or samples are
used. The fonts, Rye and Alegreya Sans, are open source (SIL Open Font License) and installed as packages.

- `apps/mini-app/public/assets` holds the pictures and `assets-manifest.json` lists them. Code asks for
  a picture by its key, never by a path built from user input.
- `apps/mini-app/public/sound` holds the music and effects. There are no character voices, by the
  owner's choice, and the default levels stay low.

## Updating the pictures

Run `scripts/sync-art.py` with the folders of the prototype and the portraits. It resizes them for
phones and rewrites the manifest. It needs Python with Pillow.

The pictures that end in `-wide` are for computers. They are drawn at their final size, and the script
keeps them.

Do not add an asset whose license is unclear. For generated art, record the prompt and revision. The
official game's art, logo and card design are not used.
