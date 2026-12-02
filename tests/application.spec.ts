import { expect,test } from "@playwright/test";
const location="00000000-0000-4000-8000-00000000000a";

test("landing search opens a populated ask form",async({page})=>{
  await page.goto("/");
  await expect(page.getByRole("heading",{name:"Search the world beyond the internet."})).toBeVisible();
  await page.getByRole("button",{name:"Library seats"}).click();
  await expect(page).toHaveURL(/\/app\/ask/);
  await expect(page.getByLabel("Your question")).toHaveValue("Is there a free seat in the college library?");
});
test("college scenario routes observations and shows a grounded answer",async({page})=>{
  await page.goto("/demo");
  await page.getByRole("button",{name:"Run scenario"}).click();
  await expect(page.getByText("Question received",{exact:true})).toBeVisible();
  await expect(page.getByText("Fictional responder",{exact:true})).toHaveCount(3,{timeout:12000});
  await expect(page.getByText(/The library has about 6–7 free seats/)).toBeVisible();
  await expect(page.getByText("High confidence",{exact:true})).toBeVisible();
  await expect(page.getByText("Answer synthesized",{exact:true})).toBeVisible();
});
test("conflicting observations stay visible and can be verified",async({page})=>{
  await page.goto("/demo");
  await page.getByRole("button",{name:/Conflicting reports/}).click();
  await page.getByRole("button",{name:"Run scenario"}).click();
  await expect(page.getByText("Low confidence",{exact:true})).toBeVisible({timeout:12000});
  await expect(page.getByText("Conflicting observations",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Request verification"}).click();
  await expect(page.getByRole("button",{name:"Verification requested"})).toBeDisabled();
  await expect(page.getByText("Fictional responder",{exact:true})).toHaveCount(3);
});
test("Marathi, no-response, privacy rejection and reset",async({page})=>{
  await page.goto("/demo");
  await page.getByRole("button",{name:/Village water supply/}).click();
  await page.getByRole("button",{name:"Run scenario"}).click();
  await expect(page.getByText(/गावात आज पाणी आले आहे. समुदायातील/)).toBeVisible({timeout:12000});
  await page.getByRole("button",{name:/No response/}).click();
  await page.getByRole("button",{name:"Run scenario"}).click();
  await expect(page.getByRole("heading",{name:"No current observation"})).toBeVisible({timeout:12000});
  await page.getByRole("button",{name:/Privacy protection/}).click();
  await page.getByRole("button",{name:"Run scenario"}).click();
  await expect(page.getByRole("alert").filter({hasText:"Human API accepts"})).toContainText("Requests to locate people");
  await page.getByRole("button",{name:"Reset demo"}).click();
  await expect(page.getByRole("heading",{name:"Is there a free seat in the college library?"})).toBeVisible();
});
test("demo registration, onboarding and real question submission",async({page})=>{
  await page.goto("/register");
  await page.getByLabel("Display name").fill("Fictional Test User");
  await page.getByLabel("Email").fill("test@example.invalid");
  await page.getByLabel("Password").fill("not-a-real-password");
  await page.getByRole("button",{name:"Create account"}).click();
  await expect(page).toHaveURL(/\/onboarding/);
  await page.getByLabel("Display name").fill("Fictional Test User");
  await page.getByRole("button",{name:"Continue",exact:true}).click();
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/app/ask");
  await page.getByLabel("Your question").fill("Are visitor passes available for the reading room today?");
  await page.getByLabel("Public location").selectOption(location);
  await page.getByRole("button",{name:"Send to community"}).click();
  await expect(page.getByRole("heading",{name:"Are visitor passes available for the reading room today?"})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Waiting for observations"})).toBeVisible();
});
test("small-screen navigation, map list, theme, and restricted admin",async({page,request})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/app");
  const mobile=page.getByRole("navigation",{name:"Mobile navigation"});
  await expect(mobile).toBeVisible();
  await mobile.getByRole("link",{name:"Map",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Intelligence map"})).toBeVisible();
  await page.getByRole("button",{name:"List",exact:true}).click();
  await page.getByRole("button",{name:/Central Library/}).click();
  await expect(page.getByRole("heading",{name:"Central Library",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Switch to light theme"}).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme","light");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.goto("/admin");
  await expect(page.getByRole("heading",{name:"Restricted access"})).toBeVisible();
  expect((await request.get("/api/admin/users")).status()).toBe(403);
});

test("workspace routes render with no browser errors",async({page})=>{
  const problems:string[]=[];
  page.on("pageerror",error=>problems.push(error.message));
  for(const [path,title] of [
    ["/app/explore","Community feed"],["/app/respond","Responder requests"],["/app/communities","Communities"],["/app/leaderboard","Leaderboard"],
    ["/app/activity","My activity"],["/app/saved","Saved items"],["/app/notifications","Notifications"],["/app/profile","Your profile"],["/app/settings","Settings"],
    ["/app/settings/privacy","Privacy controls"],["/about","About Human API"],["/terms","Terms of service"],["/privacy","Privacy policy"],["/help","Help and FAQs"]
  ]){
    await page.goto(path);
    await expect(page.getByRole("heading",{name:title,exact:true})).toBeVisible();
  }
  expect(problems).toEqual([]);
});

test("capture and check the landing at desktop and phone sizes",async({page})=>{
  await page.goto("/");
  await expect(page.getByRole("heading",{name:"See what’s happening"})).toBeVisible();
  if(process.env.HUMAN_API_CAPTURE_DIR) await page.screenshot({path:process.env.HUMAN_API_CAPTURE_DIR+"/desktop.png",animations:"disabled"});
  await page.setViewportSize({width:390,height:844});
  await expect(page.getByRole("heading",{name:/Search the world/})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  if(process.env.HUMAN_API_CAPTURE_DIR) await page.screenshot({path:process.env.HUMAN_API_CAPTURE_DIR+"/mobile.png",animations:"disabled"});
});

test("a responder can accept an assignment and submit photo evidence",async({page})=>{
  await page.goto("/app/respond");
  await page.getByRole("switch",{name:"Available to respond"}).click();
  await page.getByRole("button",{name:"Accept",exact:true}).first().click();
  await page.getByRole("link",{name:"Open request"}).first().click();
  await page.getByRole("button",{name:"Add observation",exact:true}).click();
  await page.getByLabel("Observation",{exact:true}).fill("I counted five free workstations.");
  await page.getByLabel("Attach evidence photo").setInputFiles("public/icons/icon-192.png");
  await expect(page.getByText("icon-192.png",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Send observation"}).click();
  await expect(page.getByText("Your observation was submitted.")).toBeVisible();
  const evidence=page.getByRole("link",{name:"See evidence"});
  await expect(evidence).toBeVisible();
  const response=await page.request.get((await evidence.getAttribute("href"))!);
  expect(response.ok()).toBeTruthy();
  expect(response.headers()["content-type"]).toBe("image/jpeg");
});
