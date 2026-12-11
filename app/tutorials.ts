import type { Journal, Topic } from "../internship"

// Each walkthrough uses this player's ticket and evidence. Browsing never advances a lesson.
export function taskTutorials(j: Journal): Record<Topic, string[]> {
  const order = j.receipt ? "#" + j.receipt.id : "your order"
  return {
    scope: [
      "In Trello, look in Backlog for " + j.ticket + " · Checkout reliability. Open the card.",
      "Read the description and acceptance criteria. Imagine a shopper pressing Pay twice after a slow response. What should happen to their charge?",
      "Check that Assignee shows your name. Choose In progress under Status, then close the card.",
      "Find the card in the In progress column. Return to Guide for the knowledge check.",
    ],
    retry: [
      "In Storefront, pick one product that has stock. Keep the quantity at one.",
      "Choose Place order once. Note the order number and trace, a label that follows the request through the store.",
      "While that receipt is still open, choose Replay request. This reuses the original request key.",
      "Check that the same receipt comes back without another charge. If you closed it, start with a new test order and replay that receipt.",
    ],
    sql: [
      "Finish Reproduce a retry first. Take the number from " + order + " and open SQL console.",
      "Replace the example in the editor with the SELECT query below. The number after WHERE narrows the results to one purchase.",
      "Choose Run query. Look for one row with four columns. The amount is in cents, so 2500 means $25.00.",
      "Compare the trace with " +
        (j.receipt?.trace || "the receipt") +
        ". A paid order may already show shipped. Its trace stays the same.",
    ],
    mentor: [
      "In Slack, find Direct messages and select Nina Patel. Check her name above the conversation.",
      "Mention " +
        order +
        " by number or include the trace. Describe what you observed after replaying the checkout.",
      "Ask one specific question about a slow payment. Include a question mark and write at least 25 characters in total.",
      "Send the message, read Nina’s response and use Guide to check what makes a good help request.",
    ],
    read: [
      "In GitHub, choose main and open checkout.ts. Read the original file without editing it.",
      "Find const baseMs. This number is the time the service is willing to wait, in milliseconds.",
      "Follow attempts > 1 for a guest with attempts equal to 1. The condition is false. Read the value after the colon.",
      "Add that retry allowance to the base wait. Return to the lesson and enter the result as a number.",
    ],
    test: [
      "Open checkout.ts on main in GitHub. The change stays in your draft until you commit it to a branch.",
      "Change only the number after const baseMs from " +
        (j.target - 100) +
        " to " +
        j.target +
        ". Leave pricing and inventory alone.",
      "Choose Run checks, then Replay carts. Compare the live and draft columns on all six examples. Every timeout should increase by 100 ms, with the same prices and stock decisions.",
      "Before leaving, type a short Commit message explaining the extra wait. Choose Commit & open PR to keep your work. A PR is a pull request for review.",
    ],
    review: [
      j.pr
        ? "In GitHub, open Pull requests and choose #" + j.pr + "."
        : "Finish Test a small change. After replaying the carts, enter a Commit message and choose Commit & open PR.",
      "Read the proposed changes. Confirm that only the base wait changed and all checks passed.",
      "Choose Request Nina’s review. Read her feedback. If you revise the code, run checks and replay the carts again, commit to the branch and request a fresh review.",
      "Look for Nina’s approval on the latest version. Leave the request open for your demo. Nina handles deployment.",
    ],
    demo: [
      "Finish the first seven lessons. Check that Nina approved your still-open pull request.",
      "In Demo and hand off, read your summary. Connect the single receipt to the database row and describe what stayed the same across the six carts.",
      "Write 25–500 characters about a remaining risk and how to measure it. For example, how would you notice shoppers giving up during a longer wait?",
      "Choose Present demo to share with the simulated team in Slack and close your ticket. Open Inbox to read your final review.",
    ],
  }
}

type Choice = [label: string, coaching: string]
export type PracticeCase = {
  id: string
  title: string
  page: string
  impact: string
  log: string
  clue: string
  step: string
  fix: Choice
  alternatives: [Choice, Choice]
  observation: string
  proof: Choice
  weak: Choice
  followUp: string
}

// Fictional snapshots. These cases deliberately have no action names or access to the simulation.
export function practiceCases(timeout: number): PracticeCase[] {
  return [
    {
      id: "gateway",
      title: "Provider slowdown",
      page: "Payment authorizations are timing out",
      impact:
        "A shopper waited for the payment spinner and got an error. Other shoppers report the same thing.",
      log: "payments · 504\nPOST /authorize took 65055 ms • client deadline " + timeout + " ms",
      clue: "Service logs shows a Payment baseline of 65,000 ms. The bank’s reply would take over a minute, far beyond your checkout deadline.",
      step: "In Service logs, look under Payment baseline.",
      fix: [
        "Route to standby",
        "The standby provider answers quickly. The store can keep its usual deadline.",
      ],
      alternatives: [
        [
          "Increase the deadline by 100 ms",
          "Another tenth of a second barely changes a minute-long wait. Look for a faster route to the provider.",
        ],
        [
          "Recycle pool",
          "There is no database wait in the trace. The delay is on the request to authorize payment.",
        ],
      ],
      observation: "The payment baseline returns to 100 ms. A fresh authorization takes 155 ms.",
      proof: [
        "New payments complete before the deadline and produce paid orders.",
        "Timing and the resulting orders both show that shoppers can pay again.",
      ],
      weak: [
        "An older receipt still opens.",
        "That receipt could be from before the slowdown. Check a new authorization.",
      ],
      followUp:
        "Alert when provider latency approaches the checkout deadline. Test the standby route regularly.",
    },
    {
      id: "pool",
      title: "Connection leak",
      page: "Checkout is timing out while saving orders",
      impact:
        "A batch job started a few minutes ago. Shoppers can browse, but checkout hangs while saving purchases.",
      log: "database · 503\nCheckout connection wait exceeded 3s • 30/30 slots held",
      clue: "The database lends connections to requests. Connections held is 30 out of 30, so the next request has nowhere to go.",
      step: "In Service logs, find Connections held.",
      fix: [
        "Recycle pool",
        "Recycling frees the connections that the batch job kept, giving new orders a way into the database.",
      ],
      alternatives: [
        [
          "Scale checkout",
          "More copies of checkout would compete for the same occupied connections. Free the blocked slots first.",
        ],
        [
          "Restart worker",
          "The dispatch worker handles orders after they are saved. This failure happens earlier.",
        ],
      ],
      observation: "Connections held falls to 2 out of 30. Fresh order rows begin to appear.",
      proof: [
        "The pool has free slots and new orders save without a connection timeout.",
        "Free slots explain why writes can resume. Fresh rows confirm it.",
      ],
      weak: [
        "The product catalog loads.",
        "The catalog kept working during the failure. Try to verify the write path instead.",
      ],
      followUp:
        "Make the batch job release connections even when it fails. Monitor how long each connection stays checked out.",
    },
    {
      id: "inventory",
      title: "Bad stock import",
      page: "Customers cannot reserve products",
      impact:
        "Everything went out of stock at the same instant. The warehouse confirms that it still has merchandise.",
      log: "inventory · 409\nReservation refused • SKU 001 has 0 units",
      clue: "Available stock is zero across the catalog right after an import. Compare several products, since a single sold-out item can be normal.",
      step: "In Service logs, find Available stock. A warehouse snapshot was saved before this import.",
      fix: [
        "Restore stock",
        "The earlier warehouse snapshot restores missing counts. Inventing a number for each item could promise goods the store doesn’t have.",
      ],
      alternatives: [
        [
          "Set every product to 500 units",
          "A guessed count can oversell real inventory. Use the warehouse’s recorded numbers.",
        ],
        ["Route to standby", "Checkout stops at reservation, before contacting a payment provider."],
      ],
      observation: "Counts vary by product again. A reservation for an available item succeeds.",
      proof: [
        "Warehouse counts match the catalog and an in-stock item can be reserved.",
        "Verify the numbers and the customer action that depended on them.",
      ],
      weak: [
        "One product shows a price.",
        "An item can have a price while its available count is zero. Check inventory and reservation.",
      ],
      followUp:
        "Stop imports that unexpectedly zero the whole catalog and keep a verified warehouse snapshot for recovery.",
    },
    {
      id: "traffic",
      title: "Campaign surge",
      page: "Checkout is dropping requests",
      impact:
        "The newsletter went out. Traffic jumped to eight times normal and some shoppers now see errors.",
      log: "checkout · 429\nRequest queue full • 144 req/s on 2 replicas",
      clue: "A replica is one running copy of checkout. These two copies can handle 72 requests per second together. At 144, requests are being turned away.",
      step: "In Service logs, look under Checkout replicas.",
      fix: [
        "Scale checkout",
        "Adding replicas spreads the work across more copies of checkout, giving the campaign enough capacity.",
      ],
      alternatives: [
        [
          "Recycle pool",
          "The log names a full request queue. There is no evidence that the database is out of connections.",
        ],
        [
          "Restart worker",
          "Dispatch runs after purchase. The queue rejecting requests is at the entrance to checkout.",
        ],
      ],
      observation: "Eight replicas now share the load. Fresh requests complete while traffic is still high.",
      proof: [
        "New 429 errors stop and completed orders continue during the surge.",
        "Successful requests under the original load are the strongest sign that capacity is sufficient.",
      ],
      weak: [
        "The replica count increased.",
        "The button worked, but you still need to check what shoppers experience under load.",
      ],
      followUp:
        "After the campaign ends and traffic returns to normal, use Scale down to return to two replicas. Plan capacity before the next send.",
    },
    {
      id: "worker",
      title: "Stalled fulfillment",
      page: "Paid orders are waiting for dispatch",
      impact:
        "Shoppers have receipts but no shipping notices. Payments are succeeding while the dispatch queue keeps growing.",
      log: "worker · error\nConsumer heartbeat missing • dispatch queue stopped",
      clue: "A background worker turns paid orders into shipments. Its heartbeat is a regular signal that it is running. That signal has stopped.",
      step: "In Service logs, find Dispatch queue.",
      fix: [
        "Restart worker",
        "The dispatch consumer starts taking paid orders from the queue again. Existing payments stay intact.",
      ],
      alternatives: [
        [
          "Ask shoppers to order again",
          "The store has already taken payment. A fresh purchase risks a second charge and adds to the queue.",
        ],
        [
          "Route to standby",
          "Payments are completing. Look at the step after checkout that prepares an order for shipment.",
        ],
      ],
      observation:
        "The worker reports dispatches again. The queue falls from 180 to 117. Older paid orders become shipped.",
      proof: [
        "Older orders move to shipped and the dispatch queue starts draining.",
        "A queue can take time to empty. Watch the direction and confirm real progress on older orders.",
      ],
      weak: [
        "A new payment succeeds.",
        "Payments were succeeding all along. Look for an order moving beyond paid.",
      ],
      followUp:
        "Alert on missing worker heartbeats and the age of the oldest paid order. Check that dispatch catches up after a restart.",
    },
    {
      id: "release",
      title: "Bad checkout release",
      page: "Payments fail just after a deployment",
      impact:
        "A new version went live minutes ago. Its checks passed, yet checkout is timing out. The provider reports normal response times.",
      log: "payments · 504\nPOST /authorize took 155 ms • client deadline 110 ms",
      clue:
        "Payment baseline is still 100 ms. In Deployments, the newest release cut the first-attempt deadline from " +
        timeout +
        " to 110 ms. A normal 155 ms response is now too late.",
      step: "Compare the deployment time with the first failures. Your on-call lead can use Deployments to restore a known healthy version.",
      fix: [
        "Roll back to the last healthy deployment",
        "Rolling back restores the earlier deadline quickly. The faulty code still needs a follow-up change on main.",
      ],
      alternatives: [
        [
          "Route to standby",
          "The provider is already responding normally. The latest code gives it too little time.",
        ],
        [
          "Deploy the same version again",
          "Repeating this deployment would keep the 110 ms deadline. Compare it with the last healthy version.",
        ],
      ],
      observation:
        "Deployments shows the previous version live again. A 155 ms authorization fits inside its " +
        timeout +
        " ms deadline.",
      proof: [
        "The healthy version is live and new authorizations complete within its deadline.",
        "Check the running version and the same request that failed. Passing build checks alone missed this case.",
      ],
      weak: [
        "The latest code passed its checks.",
        "Those checks passed before the outage too. Confirm the running version and fresh authorizations.",
      ],
      followUp:
        "Restore the safe deadline on a branch. Replay slow carts, add a regression test and request review before a new deployment.",
    },
    {
      id: "dependency",
      title: "Unreachable payment service",
      page: "The payment service is unreachable",
      impact:
        "This store uses a separate payment simulator. Payments have stopped even though the configured baseline and checkout code are unchanged.",
      log: "payments · 503\nPayment service unreachable • internal /authorize failed",
      clue: "A 503 here means the game server cannot get an approved reply from its configured payment service. A longer simulated deadline cannot restore that connection.",
      step: "Record the error and time in an Internal note. The game host or service owner can check the external payment simulator.",
      fix: [
        "Escalate to the host to restore the payment service",
        "The host can check the service and its connection to the game. Stay on the incident until authorization succeeds again.",
      ],
      alternatives: [
        [
          "Route to standby",
          "This control only changes simulated payment latency. The separate service still needs to be reachable.",
        ],
        [
          "Raise the checkout deadline",
          "This trace reports an unavailable service. There is no slow response to wait for.",
        ],
      ],
      observation:
        "The host restores the service. Its next authorization check returns an approved reply and purchases resume.",
      proof: [
        "The payment check succeeds and new orders stop failing with 503.",
        "Both the service connection and the checkout that depends on it are working again.",
      ],
      weak: [
        "The host says the process restarted.",
        "A running process can still be unreachable from checkout. Check a fresh authorization.",
      ],
      followUp:
        "Document who owns the optional payment service and how to verify the connection from the game server.",
    },
  ]
}
