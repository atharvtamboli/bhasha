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
  if(course!=="kn")await page.getByRole("button",{name:"Bharat Yatra",exact:true}).click();
}

async function greetings(page:Page){
  await page.getByRole("button",{name:/^Madurai/}).click();
  await page.getByRole("dialog").getByRole("button",{name:/Greetings/}).click();
}

async function playGhoomar(page:Page){
  await page.getByRole("navigation").getByRole("button",{name:"Khel",exact:true}).click();
  await page.getByRole("button",{name:"Play now",exact:true}).click();
}

test("guest onboarding",async({page})=>{await guest(page);await expect(page.getByLabel("Daily minutes")).toHaveValue("10");});
test("Tamil journey",async({page})=>{
  await enroll(page);
  await expect(page.locator(".journey-path li")).toHaveCount(5);
  await page.getByRole("button",{name:/^Jaipur/}).click();
  await expect(page.getByRole("dialog").getByRole("button",{name:/Kinship and respect/})).toBeVisible();
});
test("Telugu journey",async({page})=>{await enroll(page,"te");await expect(page.getByText("Telugu · Tamil Nadu")).toBeVisible();});
test("Kannada data-only preview",async({page})=>{await enroll(page,"kn");await expect(page.locator(".journey-path li")).toHaveCount(1);});
test("cognate instant feedback",async({page})=>{
  await guest(page);await page.getByRole("button",{name:"Start learning",exact:true}).click();
  await page.getByRole("button",{name:"Bus",exact:true}).click();await expect(page.getByRole("status")).toHaveText("Correct");
});
test("teaching gates and script-free initial lesson",async({page})=>{
  await enroll(page);await greetings(page);
  await expect(page.getByRole("heading",{name:"See the phrase"})).toBeVisible();
  await expect(page.getByText("வணக்கம்",{exact:true})).toHaveCount(0);
  await expect(page.getByRole("progressbar",{name:"Unit progress"})).toHaveAttribute("value","0");
  await page.getByRole("button",{name:"Continue",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Hear it"})).toBeVisible();
  await expect(page.getByRole("progressbar",{name:"Unit progress"})).toHaveAttribute("value","1");
});
test("reopen a guest lesson after reload",async({page})=>{
  await enroll(page);await greetings(page);await page.getByRole("button",{name:"Continue",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Hear it"})).toBeVisible();await page.reload({waitUntil:"domcontentloaded"});
  await greetings(page);await expect(page.getByRole("heading",{name:"Hear it"})).toBeVisible();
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
  await page.route("**/service/lesson/1",route=>route.abort());
  await page.getByRole("button",{name:"Continue",exact:true}).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("Check your connection");
  await expect(page.getByRole("heading",{name:"See the phrase"})).toBeVisible();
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

test("real quiz and Ghoomar after teaching a unit",async({page})=>{
  test.setTimeout(120_000);
  await enroll(page);
  await greetings(page);
  const next=page.getByRole("button",{name:"Continue",exact:true});
  for(let step=0;step<50;step++)await next.click();
  await expect(page.getByRole("heading",{name:"Check your recall"})).toBeVisible();
  await page.getByRole("button",{name:"नमस्ते",exact:true}).click();
  await page.getByRole("button",{name:"Check answer",exact:true}).click();
  await expect(page.getByRole("status")).toContainText("Correct");
  await page.getByRole("button",{name:"Back to the journey"}).click();
  await playGhoomar(page);
  await page.getByRole("button",{name:"Card 1",exact:true}).click();
  await page.getByRole("button",{name:"Card 2",exact:true}).click();
  await expect(page.getByRole("status")).toHaveText("All pairs found!");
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

