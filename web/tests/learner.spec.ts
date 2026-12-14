import { test, expect, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function guest(page:Page){
  await page.goto("/",{waitUntil:"domcontentloaded"});
  await page.getByRole("button",{name:"Start as a guest"}).click();
  await expect(page.getByRole("group",{name:"Language I want to learn"})).toBeVisible();
}
async function enroll(page:Page, course="ta"){
  await guest(page);
  await page.locator(`label.course-card:has(input[value="${course}"])`).click();
  await page.getByRole("button",{name:"Start learning", exact:true}).click();
  await page.getByRole("button",{name:"Bharat Yatra",exact:true}).click();
}

async function greetings(page:Page){
  await page.getByRole("button",{name:/^Continue.*Unit 1, Lesson 1/}).click();
}

async function playGhoomar(page:Page){
  await page.getByRole("navigation").getByRole("button",{name:"Khel",exact:true}).click();
  await page.getByRole("button",{name:"Play now",exact:true}).click();
}

test("guest onboarding",async({page})=>{await guest(page);await expect(page.getByLabel("Daily minutes")).toHaveValue("10");});
test("Tamil journey",async({page})=>{
  await enroll(page);
  await expect(page.locator(".guided-leg")).toHaveCount(5);
  await expect(page.getByRole("heading",{name:"Chennai Central"})).toBeVisible();
  await expect(page.locator(".guided-node.current").getByRole("button")).toHaveText(/Lesson 1.*Start/);
  await expect(page.locator(".guided-node.locked").first().getByRole("button")).toBeDisabled();
});
test("Telugu journey",async({page})=>{
  await enroll(page,"te");
  await expect(page.getByRole("heading",{name:"Secunderabad Station"})).toBeVisible();
  await expect(page.getByText("Tamil Nadu",{exact:true})).toHaveCount(0);
});
test("Kannada data-only preview",async({page})=>{
  await enroll(page,"kn");await expect(page.locator(".guided-leg")).toHaveCount(1);
  await expect(page.getByRole("heading",{name:"Bengaluru"})).toBeVisible();
});
test("cognate instant feedback",async({page})=>{
  await guest(page);await page.getByRole("button",{name:"Start learning",exact:true}).click();
  await page.getByRole("button",{name:"धर्म",exact:true}).click();await expect(page.getByRole("status")).toHaveText("Correct");
});
test("teaching gates and script-free initial lesson",async({page})=>{
  await enroll(page);await greetings(page);
  await expect(page.getByRole("heading",{name:"Meet",exact:true})).toBeVisible();
  await expect(page.getByText("வணக்கம்",{exact:true})).toHaveCount(0);
  await expect(page.getByRole("progressbar",{name:"Lesson progress"})).toHaveAttribute("value","0");
  await page.getByRole("button",{name:"Try it from memory",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Try it from memory"})).toBeVisible();
  await expect(page.getByRole("progressbar",{name:"Lesson progress"})).toHaveAttribute("value","1");
});
test("reopen a guest lesson after reload",async({page})=>{
  await enroll(page);await greetings(page);await page.getByRole("button",{name:"Try it from memory",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Try it from memory"})).toBeVisible();
  await page.reload({waitUntil:"domcontentloaded"});
  await expect(page.getByRole("heading",{name:"Try it from memory"})).toBeVisible();
  await expect(page.getByRole("progressbar",{name:"Lesson progress"})).toHaveAttribute("value","1");
});
test("a new learner can study six Ghoomar pairs and open the twelve-card board",async({page})=>{
  await enroll(page);await playGhoomar(page);
  await expect(page.getByText("Study these pairs before playing.")).toBeVisible();
  await page.getByRole("button",{name:"Play match",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Ghoomar Match"})).toBeVisible();
  await expect(page.getByRole("button",{name:/^Card \d+$/})).toHaveCount(12);
});
test("network failure preserves current teaching screen",async({page})=>{
  await enroll(page);await greetings(page);
  await page.route("**/service/session/1-1/normal",route=>route.abort());
  await page.getByRole("button",{name:"Try it from memory",exact:true}).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("Check your connection");
  await expect(page.getByRole("heading",{name:"Meet"})).toBeVisible();
});
test("Hindi, font sizing and theme",async({page})=>{
  await enroll(page);
  await page.getByRole("navigation").getByRole("button",{name:"Main",exact:true}).click();
  await page.getByRole("button",{name:"हिन्दी",exact:true}).click();
  await expect(page.locator("html")).toHaveAttribute("lang","hi");
  await page.getByLabel("अक्षर आकार").selectOption("22");
  await page.getByRole("button",{name:"रंग बदलें"}).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
});
test("onboarding has no critical axe violations",async({page})=>{
  await guest(page);
  const result=await new AxeBuilder({page}).analyze();
  expect(result.violations.filter(issue=>issue.impact==="critical")).toEqual([]);
});

test("real quiz and Ghoomar after teaching a lesson",async({page})=>{
  await enroll(page);await greetings(page);
  for(let step=0;step<4;step++){
    await page.getByRole("button",{name:"Try it from memory",exact:true}).click();
    await page.getByRole("button",{name:"Reveal",exact:true}).click();
    await page.getByRole("button",{name:"Got it",exact:true}).click();
  }
  await expect(page.getByRole("heading",{name:"Warm-up"})).toBeVisible();
  await page.locator(".quiz-answers button").first().click();
  await page.getByRole("button",{name:"Check",exact:true}).click();
  await expect(page.getByRole("status")).toContainText(/Correct/);
  await page.getByRole("button",{name:"Quit lesson"}).click();
  await playGhoomar(page);
  await expect(page.getByRole("button",{name:/^Card \d+$/})).toHaveCount(8);
});

test("phone shell, bottom tabs and course sheet",async({page})=>{
  await page.setViewportSize({width:1200,height:900});
  await enroll(page);
  const frame=await page.locator(".phone-frame").boundingBox();
  expect(frame?.width).toBe(392);
  const nav=page.getByRole("navigation");
  await expect(nav.getByRole("button")).toHaveCount(5);
  await nav.getByRole("button",{name:"Virasat"}).click();
  await page.getByRole("button",{name:"Tyohar"}).click();
  await expect(page.getByText("Pongal",{exact:true})).toBeVisible();
  await nav.getByRole("button",{name:"Mandli"}).click();
  await expect(page.getByText("0 XP",{exact:true})).toBeVisible();
  await nav.getByRole("button",{name:"Bhasha",exact:true}).click();
  await page.getByRole("button",{name:"Change course"}).click();
  await page.getByRole("dialog").getByRole("button",{name:/Telugu/}).click();
  await expect(page.getByRole("radio",{name:/Telugu/})).toBeChecked();
  await page.setViewportSize({width:320,height:640});
  const viewport=await page.evaluate(()=>({width:window.innerWidth,content:document.documentElement.scrollWidth}));
  expect(viewport.content).toBe(viewport.width);
  await expect(nav.getByRole("button",{name:"Main",exact:true})).toBeInViewport();
});

test("bundled TTS plays from the API for both courses",async({browser})=>{
  test.skip(!process.env.BHASHA_TEST_AUDIO,"Build the seed audio pack first");
  for(const course of ["ta","te"]){
    const page=await browser.newPage();
    try{
      await enroll(page,course);
      await greetings(page);
      await page.evaluate(()=>{
        window.Audio=new Proxy(window.Audio,{
          construct(target,args){
            const audio=Reflect.construct(target,args) as HTMLAudioElement;
            audio.addEventListener("playing",()=>document.documentElement.setAttribute("data-test-audio-playing","yes"));
            return audio;
          },
        });
      });
      const response=page.waitForResponse(res=>res.url().includes(`/seed-audio/${course}-1-1.mp3`));
      await page.getByRole("button",{name:"Play audio",exact:true}).click();
      expect((await response).ok()).toBeTruthy();
      await expect(page.locator("html")).toHaveAttribute("data-test-audio-playing","yes");
      await expect(page.getByText("TTS · unreviewed",{exact:true})).toBeVisible();
    }finally{await page.close();}
  }
});

for(const width of [320,390,430]){
  test(`guided journey fits ${width}px`,async({page},info)=>{
    await page.setViewportSize({width,height:844});
    await enroll(page);
    await expect(page.getByRole("button",{name:/^Continue.*Unit 1, Lesson 1/})).toBeInViewport();
    await expect(page.getByRole("navigation")).toBeInViewport();
    await page.screenshot({path:info.outputPath(`journey-${width}.png`)});
    await greetings(page);
    await page.getByRole("button",{name:"Try it from memory",exact:true}).click();
    await page.getByRole("button",{name:"Reveal",exact:true}).click();
    await expect(page.getByRole("button",{name:"Got it",exact:true})).toBeVisible();
    const viewport=await page.evaluate(()=>({width:innerWidth,content:document.documentElement.scrollWidth}));
    expect(viewport.content).toBe(viewport.width);
    await page.screenshot({path:info.outputPath(`recall-${width}.png`)});
  });
}

test("recall hides the phrase, replays forgotten cards, and supports skipping",async({page})=>{
  await enroll(page);
  await expect(page.getByRole("progressbar",{name:"Daily goal"})).toHaveAttribute("aria-valuemax","10");
  await greetings(page);
  const phrase=await page.locator(".lessonPhrase").first().textContent();
  await page.getByRole("button",{name:"Try it from memory",exact:true}).click();
  await expect(page.locator(".lessonPhrase")).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Skip",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Reveal",exact:true}).click();
  await expect(page.locator(".lessonPhrase").first()).toHaveText(phrase!);
  await expect(page.getByRole("group",{name:"Self-assessment"})).toBeVisible();
  await page.getByRole("button",{name:"Forgot",exact:true}).click();
  await expect(page.getByText("Saved for early review.")).toBeVisible();
  await expect(page.locator(".lessonPhrase").first()).toHaveText(phrase!);
  await page.getByRole("button",{name:"Keep going",exact:true}).click();
  await page.getByRole("button",{name:"Try it from memory",exact:true}).click();
  await expect(page.getByText("Say it aloud, then reveal the answer and check your memory.")).toHaveCount(0);
  await page.getByRole("button",{name:"Skip",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Meet",exact:true})).toBeVisible();
});

test.describe("speaking practice",()=>{
  test.use({launchOptions:{args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]}});
  test("records a local clip and allows a retry",async({page})=>{
    await enroll(page);await greetings(page);
    await page.getByRole("button",{name:"Try it from memory",exact:true}).click();
    await page.getByRole("button",{name:"Practise speaking",exact:true}).click();
    await page.getByRole("button",{name:"Record",exact:true}).click();
    await expect(page.getByText(/Recording · up to/)).toBeVisible();
    await page.getByRole("button",{name:"Stop recording",exact:true}).click();
    await expect(page.locator(".speaking-playback audio")).toHaveAttribute("src",/^blob:/);
    await page.getByRole("button",{name:"Play my recording",exact:true}).click();
    await expect(page.getByRole("button",{name:"Record again",exact:true})).toBeVisible();
    await page.getByRole("button",{name:"Continue",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Meet",exact:true})).toBeVisible();
    await expect(page.locator(".speaking-playback audio")).toHaveCount(0);
  });
});
