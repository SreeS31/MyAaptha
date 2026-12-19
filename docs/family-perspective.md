# Relationship perspectives

The family diagram labels relatives from the person selected on the canvas.
Select a person card (or its avatar), or focus the card and press Enter/Space.
The reference person is highlighted; **My view** restores the account owner's
perspective. Branch controls, profile links, messaging, and editing keep their
existing actions. Selecting a reference never updates saved relationships.

Only one person detail popup can be open. Opening another card replaces it;
clicking outside or pressing Escape closes it. Hovering does not expand cards.
Quick edit replaces the card popup, and clicking outside the editor closes it
unless a save is in progress. Editing fields inside either surface does not
trigger outside dismissal.

The web Modern, Heritage, and Compact family views share this behavior. The
native family canvas uses the same label rules and offers a My view reset.
Labels use recorded parent, spouse, and sibling links. For example, selecting
a wife shows her husband's parents as Father-in-law and Mother-in-law.
Unknown genders use neutral kinship labels. Distant relationships include
great-aunts/uncles, great-nieces/nephews, cousin degrees and generations removed.
Uncommon marriage connections show the precise path, such as Great-grandfather’s
wife or Brother-in-law’s father. Parent/child paths take precedence over marriage
paths; sharing a child is not used as a shortcut for distant blood relationships.
Unconnected contacts remain Connection. These are graph calculations, not AI
guesses about biological parentage or marriage.

The account owner's node has a relationship badge as well as its You label.
When another person is selected, the toolbar also spells out the owner's
relationship to that person. Long badges keep their full text in a tooltip.

A heart marks each recorded spouse pair or pair of parents connected to a
shared child, including a separately entered Father and Mother. A web tooltip
shows a couple for a sole Father and Mother of the same child. They see Husband
or Wife labels without creating a marriage record or granting permissions.
Other shared parents retain co-parent labels. Legacy children without a second
parent may display under a sole unambiguous spouse. Explicit unknown choices
saved since migration V98 suppress this fallback. Older unknown choices cannot
be distinguished from missing information.

This is a client display change. Existing authenticated relationship APIs and
schema remain unchanged. Contact-based saved trees that contain only generic
Connection labels cannot establish family kinship without reviewed links.

Validation covers spouse/child perspectives, in-laws, grandparents, siblings,
cousins, multiple spouses, unknown genders, disconnected contacts, cycles, and
trees with over 500 nodes. Browser tests also check parent hearts, keyboard and
avatar selection, view resets, stored edit values, and the absence of writes
when switching perspective. Native helper tests use equivalent family cases.
