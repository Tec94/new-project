// Filled in when the page goes on sale. While payLink is empty, the whole game is free and no price shows.
export const payLink = ''; // Stripe payment link. Its "after payment" address: https://<site>/?paid={CHECKOUT_SESSION_ID}
export const price = 12;   // dollars, tax included. Set the price in Stripe to "tax inclusive" too.
export const legal = '';   // address of the owner's legal notice. Fill it before the page goes online, free or for sale
export const seller = '';  // who sells this, in one sentence
export const contact = ''; // email for lost links and refunds
export const refundDays = 0; // a promise to the buyer: shows only when contact is filled too
