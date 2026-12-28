import { screen } from "@testing-library/react";
import { vi } from "vitest";

import { describeActionMenuKeyboard } from "../../__tests__/helpers/action-menu-keyboard.js";
import { MosaicMessageCard } from "./MosaicMessageCard.js";

const message = {
  id: "msg-1",
  content: "This is a great discussion point.",
  sender: { id: "user-1", name: "Alice", type: "user" as const },
  timestamp: new Date().toISOString(),
};

describeActionMenuKeyboard("MosaicMessageCard", () => {
  const onCopy = vi.fn();
  const onReply = vi.fn();
  const onBookmark = vi.fn();
  return {
    element: (
      <MosaicMessageCard
        message={message}
        onCopy={onCopy}
        onReply={onReply}
        onBookmark={onBookmark}
        replyLabel="Reply"
        moreOptionsAriaLabel="More options"
        removeBookmarkAriaLabel="Remove bookmark"
        bookmarkAriaLabel="Bookmark message"
        removeBookmarkLabel="Remove bookmark"
        bookmarkLabel="Bookmark"
        copyMessageLabel="Copy message"
        viewThreadLabel="View thread"
        likeAriaLabel={(n) => `Like ${n}`}
        dislikeAriaLabel={(n) => `Dislike ${n}`}
      />
    ),
    trigger: () => screen.getByRole("button", { name: "More options" }),
    items: [
      { name: "Copy message", spy: onCopy, args: ["msg-1", message.content] },
      { name: "Reply", spy: onReply, args: ["msg-1"] },
      { name: "Bookmark", spy: onBookmark, args: ["msg-1"] },
    ],
    typeahead: ["b", "Bookmark"],
  };
});
