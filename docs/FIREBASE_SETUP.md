# Firebase setup (one time, about 10 minutes)

Firebase is Google's free service that stores this app's users and events. You only use two websites: the Firebase Console and GitHub.

## 1. Create the project
1. Open https://console.firebase.google.com and sign in with Google.
2. Click **Create a project**, give it a name (for example `gather-events`), click **Continue**. Turn Google Analytics **off**, click **Create project**, then **Continue**.

## 2. Register the web app and copy the config
1. On the project home page click the **web icon** `</>`.
2. Nickname: `gather`. Leave Firebase Hosting **unticked**. Click **Register app**.
3. You will see `apiKey`, `authDomain`, `projectId`, `appId`. Copy these four values into Notepad. Click **Continue to console**.

## 3. Turn on login
1. Left menu: **Build > Authentication > Get started**.
2. Click **Email/Password**, switch **Enable** on, click **Save**.
3. Click **Add new provider > Google**, switch **Enable** on, pick a support email, click **Save**.
4. Open **Settings > Authorized domains > Add domain** and add `babatundeawo.github.io`.

Without step 3.4 you will see the error `auth/unauthorized-domain`.

## 4. Create the database
1. Left menu: **Build > Firestore Database > Create database**.
2. Choose a location near you, choose **Start in production mode**, click **Create**.
3. Open the **Rules** tab. Delete everything in the box, paste the full contents of `firestore.rules` from this repository, click **Publish**.

## 5. Add the four GitHub secrets
1. Open https://github.com/babatundeawo/event-management/settings/secrets/actions
2. Click **New repository secret** four times:

| Name | Value |
| --- | --- |
| `FIREBASE_API_KEY` | the `apiKey` value |
| `FIREBASE_AUTH_DOMAIN` | the `authDomain` value |
| `FIREBASE_PROJECT_ID` | the `projectId` value |
| `FIREBASE_APP_ID` | the `appId` value |

Never commit a service account key or a `.env` file.

## 6. Turn on GitHub Pages
1. Open https://github.com/babatundeawo/event-management/settings/pages
2. Under **Source** choose **GitHub Actions**.
3. Open the **Actions** tab and click **Deploy to GitHub Pages > Run workflow**. A green tick means it is live at https://babatundeawo.github.io/event-management/

## Common errors
- `auth/unauthorized-domain`: add the domain in step 3.4.
- `permission-denied`: the rules were not published (step 4.3).
- Red cross in Actions about a missing secret: redo step 5.
- Blank page: Pages Source is not set to GitHub Actions.

## Free-plan limits
The Spark plan allows about 50,000 reads and 20,000 writes per day.
