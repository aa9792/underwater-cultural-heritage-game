import test from "node:test";
import assert from "node:assert/strict";
import { unlink } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { rolldown } from "rolldown";

test("teacher previews render the shared student views without unlocking the student site", async () => {
  const output = new URL(`./.preview-${process.pid}.mjs`,import.meta.url);
  const bundle = await rolldown({
    input:fileURLToPath(new URL("../app/StudentGame.tsx",import.meta.url)),
    external:id=>id==="react" || id.startsWith("react/"),
    transform:{jsx:{runtime:"automatic"}},
  });
  try {
    await bundle.write({file:fileURLToPath(output),format:"esm"});
    const {default:Game} = await import(output.href);
    const view = (station, level, overrides={}) => renderToStaticMarkup(createElement(Game,{
      preview:{station,level,photos:true,finalView:"questions",...overrides},
    }));
    assert.match(renderToStaticMarkup(createElement(Game)),/無聲進入/);
    assert.match(view("rov","elementary",{photos:false}),/等待關主老師送出照片/);
    assert.doesNotMatch(view("rov","elementary",{photos:false}),/三張照片，可以作答/);
    assert.match(view("rov","elementary"),/在哪個海域探索/);
    assert.match(view("rov","middle"),/把三張照片用在正確的判斷/);
    assert.match(view("rov","high"),/證據界線/);
    assert.match(view("artifact","high"),/交叉驗證/);
    assert.match(view("final","high"),/下一步怎麼做/);
    assert.match(view("final","elementary",{finalView:"passed"}),/恭喜結案成功/);
    assert.match(view("final","middle",{finalView:"selfie"}),/照片只暫存在這個畫面/);
  } finally {
    await bundle.close();
    await unlink(output).catch(()=>{});
  }
});
