# Music app

My own music player: add songs on a website, stream them on iPhone and Android.

- `cloud/` is the upload website and the server behind it. It runs on Cloudflare Workers and keeps the songs in Cloudflare R2.
- `app/` is the phone app, built with React Native and Expo.

## 1. Put the website online

You need a Cloudflare account with R2 turned on and an R2 bucket called `my-music`.

1. In the [Cloudflare dashboard](https://dash.cloudflare.com), open **Workers & Pages**, select **Create application**, then **GitHub**, and pick this repository.
2. Name the project `music-app`, exactly like that, and set **Root directory** to `cloud`. Leave the build command empty and the deploy command as `npx wrangler deploy`. Select **Save and Deploy**.
3. When it has finished, open the `music-app` Worker, go to **Settings**, then **Variables and secrets** at the top of the page, and select **Add**. (The section with the same name under **Builds** is only for the build, and a password there does nothing.) Choose the type **Secret**, name it `PASSWORD`, and enter a password of at least 12 characters. Select **Deploy**.
   If the build failed, check under **Settings**, **Builds** that **Root directory** is `cloud`, then retry it.
4. Open the `workers.dev` address shown on the Worker's page, enter the password, and drop some songs in.

After that, every change on the `main` branch goes online by itself.

The website is reachable by anyone who has the address, so the password is what protects your music. Use a long one that you don't use elsewhere. Changing it also switches off every old song link.

Songs can be MP3, M4A, AAC, FLAC or WAV, up to 100 MB each, which is the upload limit of Cloudflare's free plan.

## 2. Install the app on an iPhone

You need a Mac with [Xcode](https://apps.apple.com/app/xcode/id497799835) (Expo recommends 27.1) and [Node.js](https://nodejs.org) 22.13 or newer. The app can't run in the App Store's Expo Go, because that supports only older versions.

1. In Xcode, open **Settings**, then **Accounts**, and sign in with your Apple Account.
2. Connect the iPhone with a cable, unlock it and trust the Mac. Turn on **Developer Mode** on the iPhone under **Settings**, **Privacy & Security**.
3. In Terminal, from this repository:

   ```sh
   cd app
   npm install
   npm run iphone
   ```

4. If it says no signing certificate is available, follow [Expo's signing guide](https://expo.fyi/setup-xcode-signing).
5. Open the app and enter the website address and password.

With a free Apple Account the app stops opening after 7 days. Run `npm run iphone` again to renew it.

For Android, install [Android Studio](https://developer.android.com/studio), connect the phone with USB debugging on, and run `npm run android -- --device --variant release`.

## Working on the code

```sh
cd cloud
npm install
echo 'PASSWORD=something-long-enough' > .dev.vars
npm run dev         # website and server on this computer, with a local copy of R2
npm test
npm run typecheck

cd ../app
npm install
npm run ios         # app in the simulator
npm test
npm run typecheck
```
