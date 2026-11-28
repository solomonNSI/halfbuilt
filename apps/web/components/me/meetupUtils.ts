import type { Meetup, Twin } from "@halfbuilt/shared";

export function meetupForTwin(meetups: Meetup[], twin: Twin): Meetup | undefined {
  return meetups.find(
    (m) =>
      m.status !== "declined" &&
      ((m.fromProject.id === twin.mine.id && m.toProject.id === twin.theirs.id) ||
        (m.fromProject.id === twin.theirs.id && m.toProject.id === twin.mine.id)),
  );
}

export function partnerUser(meetup: Meetup, viewerId: string) {
  return meetup.fromUser.id === viewerId ? meetup.toUser : meetup.fromUser;
}