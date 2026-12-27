import { CONTACT_EMAIL } from "./config.js";

const PAGES = {
  terms: ["Terms and conditions", [
    ["What Elevender is", "Elevender is a marketplace where merchants list products and shoppers order from them. The sale is between the shopper and the merchant. Elevender does not sell, store or deliver the goods."],
    ["Accounts", "You must be at least 18, give true information and keep your password private. You are responsible for activity on your account."],
    ["Merchants", "Describe products and prices honestly, sell only lawful goods, deliver as stated and follow the laws where you trade, including tax and licensing."],
    ["Payments", "Shoppers pay merchants directly. Elevender does not collect or verify purchase money. Merchants pay subscription fees to Elevender; a plan starts only after payment is confirmed."],
    ["Refunds and disputes", "Agree returns and refunds with the merchant. You can report a problem on the Help page. Nothing here removes rights the law gives you."],
    ["Suspension", "We may remove listings or suspend accounts and stores for fraud, unlawful goods, abuse or breaking these terms."]
  ]],
  privacy: ["Privacy policy", [
    ["What we collect", "Your name, email, phone and country; store details and images; delivery locations, orders, invoices, payment references and support messages."],
    ["Why", "To run your account, process orders and subscriptions, give support and prevent fraud."],
    ["Who sees it", "Merchants see the delivery details for orders placed with them. Published store details, including contact phone and email, are public. Authorised Elevender staff can access records for support and safety."],
    ["Services we use", "Supabase holds accounts and data, and Vercel hosts the site. Pages also load files from Google Fonts and jsDelivr. These providers may process technical data such as your IP address, possibly in other countries."],
    ["On your device", "Your browser stores your login session and shopping cart."],
    ["Your choices", "You can ask to see, correct or delete your data. Some records may be kept where the law or a dispute requires it."]
  ]]
};

export function legalPage(el, page) {
  const [title, parts] = PAGES[page];
  el.innerHTML = `<main><h1>${title}</h1><p><strong>Draft, awaiting legal review.</strong></p>${parts.map(([h, t]) => `<h2>${h}</h2><p>${t}</p>`).join("")}<h2>Contact</h2><p>${CONTACT_EMAIL}</p></main>`;
}
