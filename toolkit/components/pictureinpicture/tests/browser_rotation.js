/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const ROTATION_PREF = "media.videocontrols.picture-in-picture.rotation.enabled";

const WIDTH = 640;
const HEIGHT = 360;

/**
 * Returns the `rotate` style of the video in the player window.
 */
function getVideoRotate(pipWin) {
  let browser = pipWin.document.getElementById("browser");
  return SpecialPowers.spawn(
    browser,
    [],
    () => content.document.getElementById("playervideo").style.rotate
  );
}

/**
 * Waits for the player window to have a size, within a pixel for rounding.
 */
function waitForSize(pipWin, width, height) {
  return TestUtils.waitForCondition(
    () =>
      Math.abs(pipWin.outerWidth - width) <= 1 &&
      Math.abs(pipWin.outerHeight - height) <= 1,
    `Waiting for the player window to be ${width}x${height}`
  );
}

function waitForRotate(pipWin, rotate) {
  return TestUtils.waitForCondition(
    async () => (await getVideoRotate(pipWin)) === rotate,
    `Waiting for the video to have the rotation "${rotate}"`
  );
}

/**
 * Drags the top left rotate handle clockwise around the center of the window.
 *
 * @param {Window} pipWin
 * @param {number} degrees
 * @param {object} options
 *   Modifier keys for the mouse events, and `release: false` to leave the
 *   mouse button down.
 */
function dragHandle(pipWin, degrees, { release = true, ...modifiers } = {}) {
  let handle = pipWin.document.querySelector(
    '.rotate-handle[data-corner="top-left"]'
  );
  let rect = handle.getBoundingClientRect();
  let centerX = pipWin.innerWidth / 2;
  let centerY = pipWin.innerHeight / 2;
  // The inner corner of the handle, which no button covers.
  let startX = rect.right - 4;
  let startY = rect.bottom - 4;
  let startAngle = Math.atan2(startY - centerY, startX - centerX);
  let endAngle = startAngle + (degrees * Math.PI) / 180;
  // Stay close to the center, to not leave the window.
  let endX = centerX + 100 * Math.cos(endAngle);
  let endY = centerY + 100 * Math.sin(endAngle);

  let send = (type, x, y) =>
    EventUtils.synthesizeMouseAtPoint(x, y, { type, ...modifiers }, pipWin);
  send("mousemove", startX, startY);
  send("mousedown", startX, startY);
  send("mousemove", endX, endY);
  if (release) {
    send("mouseup", endX, endY);
  }
}

add_task(async function test_drag() {
  await withPipWindow(
    { prefs: [[ROTATION_PREF, true]], size: [WIDTH, HEIGHT] },
    async (browser, pipWin) => {
      // 91 degrees is close enough to stick to 90.
      dragHandle(pipWin, 91);
      await waitForRotate(pipWin, "90deg");
      await waitForSize(pipWin, HEIGHT, WIDTH);

      let handle = pipWin.document.querySelector(".rotate-handle");
      handle.dispatchEvent(
        new pipWin.MouseEvent("dblclick", { bubbles: true })
      );
      await waitForRotate(pipWin, "");
      await waitForSize(pipWin, WIDTH, HEIGHT);

      // Shift snaps to multiples of 15 degrees.
      dragHandle(pipWin, 34, { shiftKey: true });
      await waitForRotate(pipWin, "30deg");
      let cos = Math.cos(Math.PI / 6);
      let sin = Math.sin(Math.PI / 6);
      await waitForSize(
        pipWin,
        WIDTH * cos + HEIGHT * sin,
        WIDTH * sin + HEIGHT * cos
      );
    }
  );
});

add_task(async function test_escape_cancels_drag() {
  await withPipWindow(
    { prefs: [[ROTATION_PREF, true]], size: [WIDTH, HEIGHT] },
    async (browser, pipWin) => {
      dragHandle(pipWin, 45, { release: false, shiftKey: true });
      await waitForRotate(pipWin, "45deg");
      EventUtils.synthesizeKey("KEY_Escape", {}, pipWin);
      await waitForRotate(pipWin, "");
      ok(!pipWin.closed, "Escape only cancelled the rotation");
      EventUtils.synthesizeMouseAtPoint(
        WIDTH / 2,
        HEIGHT / 2,
        { type: "mouseup" },
        pipWin
      );
      await waitForSize(pipWin, WIDTH, HEIGHT);
    }
  );
});

add_task(async function test_keyboard_and_saved_size() {
  await withPipWindow(
    { prefs: [[ROTATION_PREF, true]], size: [WIDTH, HEIGHT] },
    async (browser, pipWin) => {
      EventUtils.synthesizeKey("]", {}, pipWin);
      await waitForRotate(pipWin, "90deg");
      EventUtils.synthesizeKey("[", {}, pipWin);
      EventUtils.synthesizeKey("[", {}, pipWin);
      await waitForRotate(pipWin, "-90deg");
      EventUtils.synthesizeKey("r", {}, pipWin);
      await waitForRotate(pipWin, "");
      await waitForSize(pipWin, WIDTH, HEIGHT);

      EventUtils.synthesizeKey("]", {}, pipWin);
      await waitForSize(pipWin, HEIGHT, WIDTH);
      let { width, height } = pipWin.getUnrotatedRect();
      Assert.equal(width, WIDTH, "The upright width is saved");
      Assert.equal(height, HEIGHT, "The upright height is saved");
    }
  );
});

add_task(async function test_pref_disabled() {
  await withPipWindow(
    { prefs: [[ROTATION_PREF, false]], size: [WIDTH, HEIGHT] },
    async (browser, pipWin) => {
      ok(
        pipWin.document.getElementById("rotate-handles").hidden,
        "The rotate handles are hidden"
      );
      EventUtils.synthesizeKey("]", {}, pipWin);
      Assert.equal(await getVideoRotate(pipWin), "", "The video is upright");
    }
  );
});
