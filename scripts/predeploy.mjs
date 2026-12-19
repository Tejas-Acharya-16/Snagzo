// Runs before every Cloudflare deploy. Stops a deploy that would put test settings live.
if (process.env.NEXT_PUBLIC_SNAGZO_TEST === "1") {
  console.error("Refusing to deploy: NEXT_PUBLIC_SNAGZO_TEST is set. Test mode opens fake payments.");
  process.exit(1);
}
console.log("predeploy ok");
