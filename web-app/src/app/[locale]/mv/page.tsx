import { MvLanding } from "@/components/mvAgent/MvLanding";

/** AI Music Video landing — the MV Agent's front door (Figma 7143:61442).
 *  Public like `/shorts`: browsing is open, Create asks for sign-in. The old
 *  MV Create room stays at `/mv/room`, reached from "Try Studio" here. */
export default function MvLandingPage() {
  return <MvLanding />;
}
