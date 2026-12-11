# Parcel checkout

This repository powers live orders in the training store. Inventory, pricing
and payment timeouts are separate policies. All prices are in cents.

## Contributing

1. Create a feature branch with `git switch -c my-change`.
2. Edit checkout.ts, pricing.ts or inventory.ts. Keep the exported signatures.
3. Run `node --experimental-strip-types --test checkout.test.mjs` with Node 22.13+.
4. Commit and push with `git push -u origin HEAD`.
5. Select **Sync Git** in the repository to bring the branch into review.
6. After approval and merge, deploy the release in the deployment dashboard.

## Production runtime

The simulator interprets a limited TypeScript subset. The server never
executes arbitrary JavaScript or test scripts from a checkout. CI runs the
five assertions above against the interpreted policies. The samples are
intentionally incomplete. Consider slow payments, high quantities, VIPs
and retries when reviewing changes.

Each editable file contains a single exported function with one parameter
called order. It may contain const declarations and a final return. Use
order fields, numeric and boolean literals, comparisons, parentheses,
arithmetic, logical operators, ternaries and Math.round, Math.floor, Math.ceil,
Math.abs, Math.max or Math.min. No imports beyond the provided Order type.
Use positive integer cents up to twice the original subtotal and an integer
timeout in the range 0–60000 ms. Out-of-range runtime results block checkout.

Only the three policy files may be changed. The interface and smoke tests
are maintained by the platform. New commits invalidate prior approvals.
