# iPhone widget

The same tasks as the web app, on your iPhone Home Screen and Lock Screen. The web app stays as it is; the widget is an extra.

![The widget in three sizes, with made-up tasks](../docs/images/screenshot-widget.png)

It shows how many tasks are left today (one tile per task, filled when done), what's next with its time, and a **Done** button on each task.

## How it works

A widget can't open the app's private storage, so it reads the **Notion copy** of your list.

```
web app  <-- sync while the app is open -->  Notion "Get It Done"  <-- about every 30 minutes, and on Done -->  widget
```

- It reads one saved view with `notion-query-data-sources`. **Done** sets that row's Done box with `notion-update-page`, and changes nothing else.
- Rows marked **Deleted in app** and `Guardrail:` alerts are left out.
- It lives in its own private artifact. `index.html` doesn't include it.

## Make your own

You need an iPhone or iPad with iOS 26.4 or later, the newest Claude app, and [step 3 of the setup](../docs/setup.md#3-notion-optional) done, so your tasks are in Notion.

1. In Notion, open your **Get It Done** database. Use a view with no filter, sorted by **Due**, latest first. Click **Copy link to view**: the 32 characters after `?v=` are the view's id.
2. In [`widget.js`](widget.js), replace `YOUR-VIEW-ID` with that id.
3. In the Claude app on your iPhone, attach `widget.js` and `widget.json` and ask: *"Make this my iPhone widget, without changing the code."*
4. Allow Notion when its card asks, then add "Widgets" from Claude to your Home Screen or Lock Screen and choose this widget.

Don't commit your own view id if your copy of this repository is public.

## Good to know

- A widget has no text box, so add tasks in the web app.
- Tapping the widget opens the Claude app, not the web app: a widget that uses a connector can't link to claude.ai. For one-tap access, open the web app's link in Safari and use Share, then **Add to Home Screen**.
- iOS decides when a widget refreshes: count on 15 to 60 minutes. The medium and large sizes have a refresh button.
- The web app syncs with Notion only while it's open. Open it to send new tasks to the widget, pick up what you ticked, and move repeating tasks to their next day.
- A task more than a week late that you tick in the widget stays open in the web app, because the app reads back finished rows only from the last week.
- **Category** in Edit Widget shows one life area, such as Work or Health.
