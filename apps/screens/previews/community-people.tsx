import {
  COMMUNITY_HOOKS_CALL,
  type CommunityOperations,
  createCommunityHooks,
} from "@composable-os/pack-community/client";
import { GroupPeople } from "../../../packs/community/blocks/community-people/group-people.tsx";
import { fakeClient, react } from "../src/fake.ts";

const community = createCommunityHooks(
  react,
  fakeClient<CommunityOperations>(COMMUNITY_HOOKS_CALL, {
    "x.community.groupPeople": {
      everyone: false,
      people: [
        {
          memberId: "mem_1",
          personId: "per_dana",
          name: "Dana Whitlock",
          forChild: "Leo Whitlock",
          childIds: ["per_leo"],
        },
        {
          memberId: "mem_2",
          personId: "per_tom",
          name: "Tom Fielding",
          forChild: "Ivy Fielding",
          childIds: ["per_ivy"],
        },
        { memberId: "mem_3", personId: "per_mei", name: "Mei Zhao", forChild: null, childIds: [] },
      ],
      nextCursor: null,
    },
    "x.community.findPeople": {
      people: [
        { personId: "per_priya", name: "Priya Nair", child: { id: "per_ava", name: "Ava Nair" } },
        { personId: "per_nadia", name: "Nadia Avalos", child: null },
      ],
      noParent: ["Avery Cole"],
    },
    "x.community.addPerson": { added: true },
    "x.community.takeOut": { out: true },
  }),
);

export default function Preview() {
  return <GroupPeople community={community} groupId="grp_kids" />;
}
