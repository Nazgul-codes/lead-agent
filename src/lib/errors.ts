import Anthropic, { CredentialsError } from "@anthropic-ai/sdk";
import { SiteFetchError } from "./fetchSite";
import { ExtractionError } from "./extract";
import { PlacesError } from "./places";

/** Turn any error from the research pipeline into a user-facing message and HTTP status. */
export function errorMessage(err: unknown): { message: string; status: number } {
  if (err instanceof SiteFetchError || err instanceof ExtractionError || err instanceof PlacesError) {
    return { message: err.message, status: 422 };
  }
  if (err instanceof CredentialsError || err instanceof Anthropic.AuthenticationError) {
    return {
      message: "Claude API credentials are missing or invalid. Set ANTHROPIC_API_KEY in .env.local.",
      status: 500,
    };
  }
  if (err instanceof Anthropic.RateLimitError) {
    return { message: "Rate limited by the Claude API. Try again in a minute.", status: 429 };
  }
  if (err instanceof Anthropic.APIError) {
    return { message: `Claude API error: ${err.message}`, status: 502 };
  }
  if (err instanceof Error && err.name === "TimeoutError") {
    return { message: "The website took too long to respond.", status: 504 };
  }
  if (err instanceof Error && err.message.startsWith("fetch failed")) {
    return { message: "Couldn't connect to that website.", status: 502 };
  }
  console.error(err);
  return { message: "Something went wrong while researching that site.", status: 500 };
}
