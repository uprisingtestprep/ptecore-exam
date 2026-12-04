const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "/Users/mesioye/Study Guide/ITILV5 Study Guide/node_modules/playwright");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");

const here = __dirname;
const port = 18991;
const base = `http://127.0.0.1:${port}`;
const shots = path.join(here, "qa_screenshots");
fs.mkdirSync(shots, { recursive: true });

const server = spawn("python3", ["-m", "http.server", String(port), "-d", here], { stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function waitForServer(request) {
  for (let i=0;i<40;i++) {
    try { const r=await request.get(`${base}/index.html`); if(r.ok()) return; } catch(e) {}
    await sleep(250);
  }
  throw new Error("Local simulator server did not start");
}

const tasks = [
 "read_aloud","repeat_sentence","describe_image","respond_to_situation","answer_short_question",
 "summarize_written_text","write_email","reading_writing_fill_blanks","reading_mc_multiple_answers",
 "reorder_paragraph","reading_fill_blanks","reading_mc_single_answer","summarize_spoken_text",
 "listening_mc_multiple_answers","listening_fill_blanks","listening_mc_single_answer",
 "select_missing_word","highlight_incorrect_words","write_from_dictation"
];

(async()=>{
  const browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  const page=await context.newPage();
  const pageErrors=[];page.on("pageerror",e=>pageErrors.push(String(e)));
  try {
    await waitForServer(context.request);
    await page.goto(base,{waitUntil:"networkidle"});
    await page.screenshot({path:path.join(shots,"01_access_gate.png"),fullPage:true});
    await page.fill("#code","PTECORE9000");await page.click("#unlock");
    await page.waitForSelector("#sim:not(.hidden)");

    for (const task of tasks) {
      await page.selectOption("#task-filter",task);
      await page.waitForFunction(t=>document.querySelector("#task-filter").value===t,task);
      const shown=await page.locator("#task-name").textContent();
      if(!shown.trim()) throw new Error(`No task heading for ${task}`);
      if(["reading_mc_single_answer","listening_mc_single_answer","select_missing_word"].includes(task)) await page.locator("#response .option").first().click();
      else if(["reading_mc_multiple_answers","listening_mc_multiple_answers"].includes(task)){await page.locator("#response .option").nth(0).click();await page.locator("#response .option").nth(1).click()}
      else if(["reading_writing_fill_blanks","reading_fill_blanks"].includes(task)){for(const s of await page.locator("#prompt select").all())await s.selectOption({index:1})}
      else if(task==="listening_fill_blanks") await page.locator("#response input").first().fill("practice");
      else if(task==="reorder_paragraph") await page.locator("#response .reorder-row button").nth(1).click();
      else if(task==="highlight_incorrect_words") await page.locator("#response .word").first().click();
      else if(["summarize_written_text","write_email","summarize_spoken_text","write_from_dictation"].includes(task)) await page.locator("#response textarea").fill("This is a saved practice response for browser validation.");
      else {
        const record=page.locator("#response .record-box button");
        await record.click();await sleep(150);
        const txt=await page.locator("#response .record-box").textContent();
        if(txt.includes("Recording")) await record.click();
      }
    }

    await page.selectOption("#task-filter","describe_image");
    await page.waitForSelector("#media img");
    await page.screenshot({path:path.join(shots,"02_image_task.png"),fullPage:true});
    let r=await context.request.get(`${base}/assets/images/pte_281.png`);if(!r.ok())throw new Error("Image asset did not return 200");
    r=await context.request.get(`${base}/assets/audio/pte_105.m4a`);if(!r.ok())throw new Error("Audio asset did not return 200");

    await page.selectOption("#task-filter","reading_mc_single_answer");
    for(let n=0;n<3;n++){await page.locator("#response .option").nth(n%4).click();if(n<2)await page.click("#next")}
    await page.click("#finish");await page.waitForSelector("#review:not(.hidden)");
    if(await page.locator("#review-list .review-item").count()<3)throw new Error("Review did not contain three completed items");
    await page.screenshot({path:path.join(shots,"03_answer_review.png"),fullPage:true});
    if(pageErrors.length)throw new Error("Page errors: "+pageErrors.join(" | "));
    console.log("OK: all 19 task types accepted input; media returned 200; microphone path stayed stable; review and screenshots passed");
  } finally { await browser.close(); server.kill("SIGTERM"); }
})().catch(e=>{server.kill("SIGTERM");console.error(e);process.exit(1)});
