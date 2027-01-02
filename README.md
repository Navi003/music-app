# Music app

My own music player: add songs on a website, stream them on iPhone and Android.

- `cloud/` is the upload website and the server behind it. It runs on Cloudflare Workers and keeps the songs in Cloudflare R2.
- `app/` is the phone app, built with React Native and Expo. It has playlists, liked songs, search and a play queue. Playlists are kept on the server, so they survive reinstalling the app.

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

The app can't run in the App Store's Expo Go, because that supports only older versions. Your Mac builds it instead.

**Prepare the Mac, once**

1. Install [Xcode](https://apps.apple.com/app/xcode/id497799835) (Expo recommends 27.1) and [Node.js](https://nodejs.org) 22.13 or newer.
2. Open Xcode and accept what it asks. In **Xcode**, **Settings**, **Components**, select **Get** next to iOS if it isn't installed yet. Under **Locations**, choose a version for **Command Line Tools**.
3. In **Xcode**, **Settings**, **Accounts**, add your Apple Account. A free one is enough.

**Prepare the iPhone, once**

1. Connect it to the Mac with a cable, unlock it and tap **Trust**.
2. In Xcode, open **Xcode**, **Open Developer Tool**, **Device Hub**, and select the iPhone.
3. On the iPhone, open **Settings**, **Privacy & Security**, **Developer Mode**. Turn it on, restart, and confirm with **Turn On**.

**Set up the project, once**

1. Open Terminal and run these one at a time:

   ```sh
   git clone https://github.com/Navi003/music-app.git
   cd music-app/app
   npm install
   npx expo prebuild -p ios
   xed ios
   ```

   If it can't install CocoaPods, install [Homebrew](https://brew.sh), run `brew install cocoapods`, and repeat the last two commands.

2. Xcode opens the project. Click **MyMusic** at the top of the left column, then **MyMusic** under **Targets**, then **Signing & Capabilities**.
3. Keep **Automatically manage signing** on, and choose your name under **Team**. If Xcode says the bundle identifier isn't available, add a few letters to the end of it.

**Install the app**

1. With the iPhone connected and unlocked, run this in the same Terminal window, and pick the iPhone if asked. The first time takes a while.

   ```sh
   npm run iphone
   ```

   If macOS asks for your password to use the signing key, enter your Mac password and select **Always Allow**.

2. If the iPhone says the developer isn't trusted, open **Settings**, **General**, **VPN & Device Management** on it, select your Apple Account and tap **Trust**.
3. Open **My Music** and enter your website address and password.

With a free Apple Account the app stops opening after 7 days. Connect the iPhone and run `npm run iphone` again in `music-app/app` to renew it.

**Update the app later**

Connect the iPhone, unlock it, and run these in Terminal:

```sh
cd ~/music-app
git pull
cd app
npm install
npm run iphone
```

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
