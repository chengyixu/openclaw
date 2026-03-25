import { gh } from "../gh";
import { bold, green, cyan } from "../format";

export function checkout(prNumber: string): void {
  const num = parseInt(prNumber, 10);
  if (isNaN(num)) {
    console.error("Error: PR number must be a valid integer.");
    process.exit(1);
  }

  console.log(bold(`Checking out PR #${num}...`));

  const result = gh(`pr checkout ${num}`);
  if (result) {
    console.log(result);
  }

  console.log(green(`Checked out PR #${num} successfully.`));
}
