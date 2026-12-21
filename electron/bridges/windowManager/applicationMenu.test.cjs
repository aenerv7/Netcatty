const assert = require("node:assert/strict");
const test = require("node:test");
const manager = require("../windowManager.cjs");

const app = { name: "PiTTY Beta" };
const Menu = { buildFromTemplate: (template) => template };

function labels(menu) {
  return menu.flatMap(({ label, submenu }) => [
    label,
    ...submenu.filter((item) => item.type !== "separator").map((item) => item.label),
  ]);
}

test("macOS menu preserves the localized Quit shortcut across language changes", () => {
  const handlers = new Map();
  manager.registerWindowHandlers({ handle: (key, fn) => handlers.set(key, fn), on() {} }, {});
  const setLanguage = handlers.get("netcatty:setLanguage");
  let menu = manager.buildAppMenu({ ...Menu, setApplicationMenu: (next) => { menu = next; } }, app, true);

  try {
    setLanguage(null, "zh-CN");
    const [application, edit, view, window] = menu;
    assert.deepEqual(application.submenu.filter((item) => item.role).map(({ role, label }) => [role, label]), [
      ["about", "关于 PiTTY Beta"],
      ["hide", "隐藏 PiTTY Beta"],
      ["hideOthers", "隐藏其他应用"],
      ["unhide", "全部显示"],
    ]);
    const quit = application.submenu.at(-1);
    assert.equal(quit.label, "退出 PiTTY Beta");
    assert.equal(quit.accelerator, "Command+Q");
    assert.equal(quit.role, undefined, "a native quit role would bypass the menu click handler");
    assert.equal(typeof quit.click, "function");
    assert.equal(edit.submenu.find((item) => item.role === "copy").label, "拷贝");
    assert.equal(view.submenu.find((item) => item.accelerator === "Alt+CommandOrControl+I").label, "切换开发者工具");
    assert.equal(window.submenu.find((item) => item.role === "minimize").label, "最小化");

    setLanguage(null, "es-MX");
    assert.equal(menu[0].submenu[0].label, "Acerca de PiTTY Beta");
    assert.equal(menu[1].label, "Edición");
    setLanguage(null, "unknown");
    assert.equal(menu[0].submenu[0].label, "About PiTTY Beta");
  } finally {
    setLanguage(null, "en");
  }
});

test("every built-in macOS menu command has an explicit translation in each UI language", () => {
  const english = labels(manager.buildAppMenu(Menu, app, true, "en"));
  assert.ok(english.every(Boolean), "English labels must not depend on the OS language");

  for (const language of ["zh-CN", "zh-TW", "es", "ru", "ar"]) {
    const translated = labels(manager.buildAppMenu(Menu, app, true, language));
    assert.equal(translated.length, english.length);
    assert.equal(translated[0], app.name);
    for (const [index, label] of translated.entries()) {
      if (index === 0) {
        continue;
      }
      assert.ok(label, `${language}: missing ${english[index]}`);
      assert.notEqual(label, english[index], `${language}: untranslated ${label}`);
    }
  }
});
