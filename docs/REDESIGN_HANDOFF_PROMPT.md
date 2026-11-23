# Blackout App UI/UX Redesign — Complete Context & Implementation Handoff Prompt

> **How to use this document in a new chat:**  
> Paste or attach this file (`docs/REDESIGN_HANDOFF_PROMPT.md`) in a fresh chat and tell the assistant to continue from **Section 6 (Immediate Next Task)** while obeying **Section 2 (Core Rules & Design Language)**.

---

## 1. Project Identity & Tech Stack

- **App Name:** Blackout (`com.blackout.app`) — Privacy-first offline Android Digital Wellbeing & App Blocker. No cloud sync, no remote fetching; all assets & user data stay 100% local on device.
- **Workspace Path:** `/home/hashirsajid58200p/Documents/Coding/Projects/apps/blackout`
- **Stack:**
  - React Native + Expo (`App.tsx`, `src/screens/*`, `src/components/*`, `src/context/AppContext.tsx`)
  - NativeWind v4 + `StyleSheet` inline tokens (`src/theme/tokens.ts`)
  - `react-native-svg` for charts, shields, icons
  - Local Storage: `StorageService` (`src/services/storage.ts`) backed by AsyncStorage (`RKStorage`)
  - Native Android Kotlin modules (`android/app/src/main/java/com/blackout/...`), including `BlackoutAccessibilityService.kt` (enforces app blocking + overlay + 5-min warning)
- **Live Test Device:** Physical Android phone attached over ADB (`Infinix X6833B`, device ID `10275333B5001336`, resolution `1080x2460`).
  - Debug APK embeds the JS bundle (`BLACKOUT_DEV_SERVER = false` in `android/app/build.gradle`), so installing via `cd android && ./gradlew installDebug` does **not** require Metro running.
  - **CRITICAL:** Never clear or wipe `com.blackout.app` app data on the phone unless explicitly instructed (keep user's `tracked_apps` and `settings` intact).

---

## 2. Strict Working Rules & User Preferences

1. **One Screen at a Time:** Build/update ONE screen or feature milestone, run TypeScript + Jest + `./gradlew installDebug`, take a live ADB screenshot (`adb exec-out screencap -p`) and show it / verify it cleanly, and get user approval before moving to the next screen.
2. **Git Discipline:**
   - One conventional commit per completed milestone (`git add` & `git commit`).
   - **NEVER** run `git push` — user pushes manually when finished.
3. **Corner Radius Consistency (MANDATORY):**
   - **Strictly half-rounded corners everywhere** — NO full-pill `borderRadius: 999` capsules on buttons, FABs, badges, or chips (except true circular indicators/avatars where `1:1` circle makes sense, though profile/app icons use clean rounded squares/circles consistently).
   - Standard radii across redesigned screens:
     - Primary CTAs & prominent pills: `borderRadius: 14`
     - Secondary buttons, segmented tabs, nav pills: `borderRadius: 10–12`
     - Cards & Floating `+` Add App FAB (`52x52`): `borderRadius: 16`
     - Floating app badges around donut: squircle (`borderRadius: 10`–`12`, proportional to badge size)
4. **Standard Mobile Iconography:**
   - Always use recognizable, authentic Android/Material mobile icons (`bar_chart` for Usage Access, `layers` for Display Over Apps, `accessibility_new` for Accessibility, `battery_charging_full` for Battery Optimization, `notifications` for Notifications, standard pencil/edit, standard plus `+`, standard preset icons for Focus Modes, etc.). Never invent weird custom geometric blobs as UI icons.
5. **Anti-AI-Slop Rules:**
   - Minimalist, warm-dark (`#1C1B1B`) / warm-cream (`#FAF1EC`) editorial aesthetic — no purple neon glows, no heavy stacked boxes inside boxes, no fake sample numbers on live views, and keep screens uncluttered without pushing key actions below long scrolling lists.
6. **Communication Style:** User frequently communicates in **Roman Urdu** (if user prompts in Roman Urdu, reply in Roman Urdu — never Urdu/Hindi script; concise 3–4 line replies with clickable `file://` links).

---

## 3. Color System & 5-Theme Architecture (`src/theme/tokens.ts`)

Blackout supports **5 user-selectable accent themes** across **Light & Dark modes**:

| Theme Key | Accent Hex | Dark Shades Ramp (Ring / Multi-segment) | Primary Ink on Accent |
|---|---|---|---|
| `coral` | `#E8A08F` | `["#E8A08F", "#EFAFA0", "#F5BFB3", "#FAD3CB"]` | `#2A1714` / `#965043` |
| `ocean` | `#8ED3CC` | `["#8ED3CC", "#A3DDD7", "#BBE7E2", "#D3F0ED"]` | `#102D2A` / `#276862` |
| `glacier` | `#9CBFF0` | `["#9CBFF0", "#B0CEF4", "#C5DCF7", "#DCE9FA"]` | `#142438` / `#315D94` |
| `mint` | `#A9D8B2` | `["#A9D8B2", "#BCE2C3", "#CFEBD4", "#E2F4E6"]` | `#193322` / `#326343` |
| `apricot` | `#EDB075` | `["#EDB075", "#F2C397", "#F6D5B7", "#FAE7D4"]` | `#302113` / `#8B4C1F` |

**Redesigned Screen Canvas Tokens (Screens 01–04):**
- **Dark Mode:** Canvas `#1C1B1B`, Card/Surface `#252323`–`#272525`, Subtle border `#2E2B2A`–`#343130`, Primary ink `#F5F3F0`–`#F7F5F2`, Secondary ink `#ACA6A0`–`#C0BAB5`.
- **Light Mode:** Canvas `#FAF1EC`, Surface `#FFFFFF` (or `tokens.accentContainer`), Subtle border `#E8DDD6`, Primary ink `#181715`, Secondary ink `#5F5955`–`#4E4946`.

---

## 4. Mascot & Avatar Art Direction + Asset Processing Pipeline

Every generated artwork starts in **Coral theme** on a **100% transparent PNG background (`RGBA`)**, and must be exported in all **5 themes** (`coral`, `ocean`, `glacier`, `mint`, `apricot`) under `assets/`.

### A. Cat Mascot Illustration Style
- Flat 2D editorial spot illustration, uniform bold charcoal-black ink outlines, flat pastel Coral (`#FAD6D3` / `#E8A08F`) fur/accents, dark charcoal (`#242222`) device props, tall white oval eyes with bold black pupils (closed curved happy/sleeping eyes only for sleeping/night poses), tiny coral nose, tiny `w` mouth, 3 coral whiskers/dashes, flat soft coral oval shadow under the cat, 100% transparent PNG.
- **How cat 5-theme variants are made:** Because cats are pure ink + white + coral fills (no human skin), Python Pillow HSV hue-shifting transforms Coral hue pixels (`ss > 0.05 and vv > 0.18`) cleanly into `ocean`, `glacier`, `mint`, and `apricot` while keeping black outlines and white eyes untouched.

### B. Profile Avatar Style (NEW — 3D Matte Clay)
- **Style:** 3D tactile matte clay sculpt portrait (head-and-shoulders bust), smooth rounded geometric proportions, soft studio ambient occlusion, minimalist dot/pill eyes and gentle smile, crisp silhouettes.
- **Format:** `1:1` square aspect ratio, **1080p (`1080x1080` or `1254x1254` resized/cropped cleanly)**, **100% transparent PNG** (no circular border or colored background baked into the PNG — the app renders the active theme surface/accent ring behind it).
- **Color Rule (CRITICAL GOTCHA FOR NEXT CHAT):**
  - Each avatar wears **pastel Coral (`#E8A08F` / `#FAD3CB`) clothing / scarf / collar / hoodie / blazer / hijab accents** alongside natural skin tones, hair, and charcoal inner shirts.
  - **ONLY the Coral clothing/accents must shift when switching themes (`coral`, `ocean`, `glacier`, `mint`, `apricot`)!**
  - **WARNING:** Naive cat tinting (`ss > 0.05`) WILL turn warm human skin/lips/brown hair green or blue in Ocean/Glacier/Mint! You MUST isolate Coral hue/saturation/value bounds carefully (or build/verify targeted hue masks per avatar via `read_file`) so skin tones & hair stay 100% natural and ONLY Coral fabric changes per theme!

### C. Verified Fresh Assets Currently Waiting in `/home/hashirsajid58200p/Downloads/assets/`
All 18 PNGs below were inspected and confirmed **RGBA with `(0, 0, 0, 0)` transparent backgrounds**:

**4 Time-of-Day Home Cats:**
1. **Good Morning (5 AM – 12 PM):** `cat1_good_morning_full_hd.png` (`1920x1080` RGBA)
2. **Good Afternoon (12 PM – 4 PM):** `Curious Cat’s Cozy Book Nook.png` (`1536x1024` RGBA — note curly apostrophe `’`)
3. **Good Evening (4 PM – 8 PM):** `Kawaii Cat with Teacup at Sunset.png` (`1536x1024` RGBA)
4. **Good Night (8 PM – 5 AM):** `Sleeping Pink Cat Under Crescent Moon.png` (`1536x1024` RGBA)

**5 Male 3D Clay Avatars (`1254x1254` RGBA):**
1. `Friendly Bearded Man in Coral-Collared Sweater.png`
2. `Clay-Style Portrait with Coral Drawstrings.png`
3. `Smiling 3D Portrait in Coral and Charcoal.png`
4. `Clay-Style Bearded Man Portrait.png`
5. `Friendly Clay-Style Portrait with Coral Details.png`

**5 Female 3D Clay Avatars (`1254x1254` RGBA):**
1. `Warm Smiling Woman Portrait.png`
2. `Smiling Woman in Coral Cardigan.png`
3. `Cheerful Twin Afro Puff Avatar.png`
4. `Friendly 3D Portrait with Coral Blazer.png`
5. `Smiling Woman in Coral Hijab.png`

*(Visually inspect all 14 new PNGs with `read_file` before cropping tight, generating 5-theme variants into `assets/redesign/` and `assets/avatars/`, and deleting temp copies if unneeded.)*

---

## 5. Chronological Progress & Current Git State

### Committed Milestones (on `main`, NOT pushed)
- **`2c406b6` — `feat(ui): implement redesigned Welcome screen (Screen 01)`**
  - Implemented `src/screens/WelcomeScreen.tsx` + `assets/redesign/welcome-hero-{coral,ocean,glacier,mint,apricot}.png`.
  - Clean warm dark/cream canvas, Coral-to-theme hero cat card, `"Take back your time."` headline, `"Get started"` CTA.
- **`8afb4ac` — `feat(ui): implement redesigned Onboarding screen (Screen 02)`**
  - Implemented `src/screens/OnboardingScreen.tsx` + `assets/redesign/onboarding-hero-{...}.png`.
  - Awake guard-shield cat hero, single-line `"Set boundaries, stay focused."`, 3 horizontal highlight cards (`"Daily\nApp Limits"`, `"Instant\nFocus Lock"`, `"Zero\nDistractions"`).
- **`4589ed8` — `feat(ui): implement redesigned Permissions screen (Screen 03) and remove Skip on Onboarding`**
  - Removed `"Skip"` button from `OnboardingScreen.tsx`.
  - Implemented `src/screens/PermissionsScreen.tsx` + `assets/redesign/permissions-hero-{...}.png`: floating top-left back button, checklist cat illustration, 5 uniform `<Switch />` rows with Material Symbols SVG icons (`bar_chart`, `layers`, `accessibility_new`, `battery_charging_full`, `notifications`), step 3 dot indicator.

### Uncommitted Work-in-Progress Sitting on Top of `4589ed8`
Right now the working tree has clean WIP code for Screen 04 v1 that passed `npx tsc --noEmit` + `11/11` Jest suites (`102/102` tests) and was visually verified on device, **before** the user gave the next batch of Home + Profile requirements:
- `assets/redesign/home-hero-{coral,ocean,glacier,mint,apricot}.png` (`960x525` RGBA — lounging clock cat)
- `src/types/index.ts`, `src/services/storage.ts`, `src/context/AppContext.tsx`: Added `userName?: string` to `Settings` and `updateUserName(name)`.
- `src/screens/WelcomeScreen.tsx`: Added `"What would we call you?"` `TextInput` inside `KeyboardAvoidingView`, plus `borderRadius: 14` on primary CTA.
- `src/screens/OnboardingScreen.tsx`, `src/screens/PermissionsScreen.tsx`: Updated primary CTA `borderRadius: 14`.
- `App.tsx`, `src/components/BottomNavBar.tsx`: Updated background colors on redesigned screens to Dark `#1C1B1B` / Light `#FAF1EC`, half-rounded `borderRadius: 10` nav pill.
- `src/components/OrbitalUsageChart.tsx`: Built orbital SVG segmented donut (`186px`, `strokeWidth: 12`, `312x308` stage) with proportional floating `<AppIcon>` badges (`24..44px` via `Math.sqrt(usedMs / maxAppMs)`). Note: **Wrap floating `<Pressable>` badges inside `<View style={{ position: "absolute", left, top, width, height }}>`** because NativeWind/RN Android drops `position: "absolute"` on `<Pressable style={({pressed})=>...}>`!
- `src/screens/HomeScreen.tsx` & `src/__tests__/homeRedesign.test.ts`: Removed top-left Blackout logo and top-right Bell icon, placed `OrbitalUsageChart` centered, placed `Focus Session` above `Daily App Limits` (locked-first sorting, collapsed to 3 rows + expand toggle), and added `+` Floating Action Button (`52x52`, `borderRadius: 16`) right above `BottomNavBar`.

---

## 6. Immediate Next Task — Finish Screen 04 (`HomeScreen`) + User Profile & Time-of-Day System

Before moving to Screen 05, complete **all** of these user-requested changes on top of the current WIP:

### A. Asset Processing (Cats + 3D Clay Avatars)
1. Trim/normalize the 4 time-of-day cat illustrations (`cat1_good_morning_full_hd.png`, `Curious Cat’s Cozy Book Nook.png`, `Kawaii Cat with Teacup at Sunset.png`, `Sleeping Pink Cat Under Crescent Moon.png`) and generate all 5 theme variants into `assets/redesign/`:
   - `home-cat-morning-{coral,ocean,glacier,mint,apricot}.png`
   - `home-cat-afternoon-{coral,ocean,glacier,mint,apricot}.png`
   - `home-cat-evening-{coral,ocean,glacier,mint,apricot}.png`
   - `home-cat-night-{coral,ocean,glacier,mint,apricot}.png`
2. Crop/resize all 10 avatar PNGs (`1:1`, crisp `1080x1080`, under `assets/avatars/`) and generate **skin-safe 5-theme variants** (`{id}-{coral,ocean,glacier,mint,apricot}.png`) where **ONLY the Coral clothing/hijab/cardigan/blazer/drawstrings recolor**, leaving skin, hair, and facial features natural. Visually verify rendered outputs with `read_file`!

### B. Time-of-Day Greeting + Dynamic Cat (`HomeScreen.tsx`)
- Replace static `"Welcome back"` with time-of-day greetings:
  - **5:00 AM – 11:59 AM (`05 <= h < 12`):** `"Good Morning"` + `home-cat-morning-{theme}`
  - **12:00 PM – 3:59 PM (`12 <= h < 16`):** `"Good Afternoon"` + `home-cat-afternoon-{theme}`
  - **4:00 PM – 7:59 PM (`16 <= h < 20`):** `"Good Evening"` + `home-cat-evening-{theme}`
  - **8:00 PM – 4:59 AM (`h >= 20 || h < 5`):** `"Good Night"` + `home-cat-night-{theme}`
- Display the user's name right below/beside the greeting.
- **Name must NOT be directly editable on `HomeScreen`** (remove tap-to-edit on the name label on Home; name is edited ONLY inside the Profile screen!).

### C. User Profile System + First-Launch Onboarding + Custom 10MB Photo Upload
- **Data Model (`src/types/index.ts`, `storage.ts`, `AppContext.tsx`):**
  - Extend `Settings` (or create clean `UserProfile` fields inside `Settings`):
    - `userName?: string`
    - `userGender?: "male" | "female"`
    - `avatarType?: "preset" | "custom"`
    - `avatarId?: string` (one of `male-1..5` or `female-1..5`)
    - `customAvatarUri?: string` (local persisted file URI inside app document/files directory or base64/persisted copy so gallery deletion doesn't break it)
  - Expose `updateProfile(...)` in `AppContext.tsx`.
- **Onboarding (`WelcomeScreen.tsx` + fallback setup on first open):**
  - When app starts for the first time, ask **Name** (`"What would we call you?"`), **Gender** (`Male` / `Female`), and **Avatar Selection** (filtered by selected gender: 5 Male 3D clay avatars OR 5 Female 3D clay avatars, PLUS `"Upload Custom"` photo option).
- **Home Top-Right Entry & User Profile Screen/Modal:**
  - Where the Notification bell used to be (top-right of `HomeScreen`), render the user's **Profile Avatar** (`1:1`, half-rounded `borderRadius: 12–14` or clean framed avatar matching half-rounded system, showing theme-tinted preset or custom photo).
  - Tapping the avatar opens the **User Profile screen/modal**, where the user can:
    1. Edit **Name**
    2. Switch **Gender** (`Male` / `Female`) — switches preset grid between the 5 male and 5 female 3D clay avatars
    3. Pick any of the 5 gender-matched 1:1 HD preset avatars (which visually reflect the active color theme on their outfit!)
    4. Upload a **Custom Avatar Photo** from device gallery (`expo-image-picker` or native picker; check dependencies in `package.json` first!) with **strict 10 MB file size validation (`<= 10 * 1024 * 1024` bytes)** — show a clear error alert if > 10 MB, and copy locally if using content:// URI so it stays offline-safe.

### D. `OrbitalUsageChart.tsx` Refinements
1. **Remove ALL little ambient dots** around the orbital ring (`ambientDots` array / circles — completely gone).
2. **Theme-Colored Floating Icon Borders:** Change floating app badge outlines from plain white/dark to the **active theme color** (with stronger accent highlight when selected).
3. **Click Anywhere on a Donut Bar Segment:** Make tapping any point along a donut arc segment select that corresponding app cleanly (using SVG arc touch / overlay hit-test or polar-angle geometry like `DonutChart.tsx` `atan2(dy, dx) + PI/2`), **highlighting BOTH the tapped ring segment AND its floating app badge** (plus showing its usage breakdown cleanly!). Tapping the selected bar/badge again or tapping center clears selection back to total.
4. **Move `"View full stats"` INSIDE the Donut Circle:** Place the `"View full stats >"` action neatly inside the center ring beneath `"TODAY"` and the total time (removing any standalone `"View full stats"` bar below/outside the chart).

### E. `Focus Mode` Card with 3 Visual Icon Presets (`HomeScreen.tsx`)
- Replace the old `15m | 25m | 45m | 60m` + `Start` duration strip with **3 clean visual icon-based focus presets** inspired by the user's reference style (NO `+ Create` button — user explicitly requested **3 ready presets only**):
  - e.g., **Work Time** (briefcase icon, e.g. `45m`), **Deep Study / Reading** (book/lamp or laptop icon, e.g. `25m`), **Me Time / Unwind** (coffee cup or moon icon, e.g. `15m`) — half-rounded (`borderRadius: 14`) icon tiles separated neatly, tapping starts or toggles that Focus Session with its preset duration, and when active shows clear remaining timer + Stop option!

### F. Screen 04 Verification Checklist Before Committing
1. Ensure tests in `src/__tests__/homeRedesign.test.ts` cover time-of-day greeting buckets (5–12, 12–16, 16–20, 20–5), profile name/gender/avatar persistence + 10MB limit guard, orbital segment selection & no ambient dots, and 3 icon focus presets.
2. Run: `npx tsc --noEmit && npm test -- --watchAll=false` (must pass 100%).
3. Run: `cd android && ./gradlew installDebug`.
4. Verify live UI on Infinix device (`10275333B5001336`) via ADB screenshots (both Dark & Light modes, plus Profile open, Donut segment tap, and Focus active state), check `logcat`, show screenshots, get user approval, then commit cleanly (without pushing!).

---

## 7. Remaining Screens Roadmap (After Screen 04 Approved & Committed)

Existing reference mockups and generated sticker starters live in `redesign/` (inspect each pair before building; tweak cat illustrations/corners to match Screens 01–04 half-rounded aesthetic and theme tinting):

| # | Screen / Flow | Target Files | Existing References in `redesign/` |
|---|---|---|---|
| **05** | **Add App Limit** | `src/screens/AddAppScreen.tsx` | `Dual-Theme App Limit Screens.png`, `Sleeping Cat with Smartphone App Grid.png` |
| **06** | **Allowance Editor Modal** | `src/components/AllowanceEditorModal.tsx` | `Set App Limit_ Dark and Light Modes.png`, `Sleeping Cat and Hourglass Sticker.png` |
| **07** | **Stats — Weekly Overview** | `src/screens/StatsScreen.tsx`, `BarChart.tsx` | `Blackout Activity Analytics Dashboard.png`, `Sleepy Cat Hugging Rising Bars.png`, `Contented Cat Embracing Rising Bar Chart.png` |
| **08** | **Stats — 30-Day View** | `src/screens/StatsScreen.tsx` | `Blackout Activity_ Dark and Light Modes.png`, `Cozy Cat Hugging a Calendar.png` |
| **09** | **Activity Export Report** | `src/screens/StatsScreen.tsx` / export service | `Blackout Activity Report UI Mockup.png`, `Sleepy Cat Hugging a Report.png` |
| **10** | **Settings Screen** | `src/screens/SettingsScreen.tsx` | `Blackout Settings_ Dark and Light Themes.png`, `Sleeping Cat Hugging a Coral Gear.png` |
| **11** | **Banking / Essential Exclusions** | `src/screens/SettingsScreen.tsx` / modal | `Dark and Light App Settings Screens.png` |
| **12** | **Time's Up Blocker Overlay + 5m Warning** | `android/.../BlackoutAccessibilityService.kt` | `Instagram Time’s Up_ Dark and Light Modes.png`, `Purring Cat Shield Sticker.png`, `Sleeping Cat Shield Guardian.png` |

---

## 8. Key Technical Gotchas Discovered Earlier

- **`Pressable` + `position: "absolute"` on Android/NativeWind v4:** Never rely on `style={({ pressed }) => ({ position: "absolute", left, top })}` on `<Pressable>`. Always wrap `<Pressable>` inside `<View style={{ position: "absolute", left, top, width, height }}>`.
- **Android Cold Launch Navigation to Home during ADB QA:** Because Accessibility Service permission is currently OFF on the test phone (`10275333B5001336`), launching `MainActivity` opens on `PermissionsScreen`. To inspect `HomeScreen` via ADB without granting accessibility or breaking state, tap the top-left Back button `(96, 195)` then the Home tab `(180, 2340)` (coordinates on `1080x2460`).
- **Expo Image Picker / File Copy:** Check `package.json` and `app.json` before adding or calling an image picker for the custom profile avatar (`<= 10 MB`).

---

## 9. Copy-Paste Starter Prompt for the New Chat

> Please read `docs/REDESIGN_HANDOFF_PROMPT.md` completely first. We are continuing the Blackout UI/UX redesign from **Section 6 (Finish Screen 04 `HomeScreen`, Time-of-Day 4 Cats, User Profile + Male/Female 3D Clay Avatars with 10MB Custom Upload, `OrbitalUsageChart` segment tap + theme outlines + inner `View full stats` + no dots, and 3-Icon Focus Mode presets)**.  
> Follow all rules strictly: keep half-rounded corners everywhere, shift ONLY the Coral clothing/accents on the 3D clay avatars across all 5 themes (`coral`, `ocean`, `glacier`, `mint`, `apricot`) without tinting skin/hair, verify assets visually with `read_file`, pass `tsc` + `jest`, install on the connected Android phone via `./gradlew installDebug` + ADB screenshot check, and show me the result before committing (no `git push`).
