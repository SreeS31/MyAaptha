export type WorkspaceSection = {label:string;href:string;icon:string;sidebarChildren?:boolean;tabs:{label:string;href:string}[]};
export const primaryNavigation:WorkspaceSection[] = [
  {
    "label": "Relationship tree",
    "href": "/relationship-tree",
    "icon": "",
    "tabs": [
      {
        "label": "Relationship tree",
        "href": "/relationship-tree"
      }
    ]
  },
  {
    "label": "Dashboard",
    "href": "/dashboard",
    "icon": "",
    "tabs": [
      {
        "label": "Dashboard",
        "href": "/dashboard"
      }
    ]
  },
  {
    "label": "Feed",
    "href": "/online-feed",
    "icon": "",
    "tabs": [
      {
        "label": "Feed",
        "href": "/online-feed"
      },
      {
        "label": "My posts",
        "href": "/posts"
      },
      {
        "label": "Followers",
        "href": "/followers"
      },
      {
        "label": "Following",
        "href": "/following"
      },
      {
        "label": "Diary & memories",
        "href": "/feed"
      }
    ]
  },
  {
    "label": "Messages",
    "href": "/messages",
    "icon": "",
    "sidebarChildren": true,
    "tabs": [
      {
        "label": "Chats",
        "href": "/messages"
      },
      {
        "label": "Introductions",
        "href": "/introductions"
      },
      {
        "label": "My circles",
        "href": "/circles"
      },
      {
        "label": "My contacts",
        "href": "/contacts"
      }
    ]
  },
  {
    "label": "My life",
    "href": "/health",
    "icon": "",
    "sidebarChildren": true,
    "tabs": [
      {
        "label": "Health",
        "href": "/health"
      },
      {
        "label": "MyAaptha AI",
        "href": "/myaaptha-ai"
      },
      {
        "label": "Finance",
        "href": "/finance"
      },
      {
        "label": "Career",
        "href": "/career"
      },
      {
        "label": "Calendar",
        "href": "/calendar"
      },
      {
        "label": "Life timeline",
        "href": "/timeline"
      },
      {
        "label": "Interests",
        "href": "/interests"
      },
      {
        "label": "Advisors & well-wishers",
        "href": "/advisors"
      }
    ]
  },
  {
    "label": "My profile",
    "href": "/profile",
    "icon": "",
    "sidebarChildren": true,
    "tabs": [
      {
        "label": "My profile",
        "href": "/profile"
      },
      {
        "label": "Trust center",
        "href": "/trust"
      }
    ]
  },
  {
    "label": "Account & tools",
    "href": "/settings",
    "icon": "",
    "sidebarChildren": true,
    "tabs": [
      {
        "label": "Settings",
        "href": "/settings"
      },
      {
        "label": "Notifications",
        "href": "/notifications"
      },
      {
        "label": "Privacy & blocked accounts",
        "href": "/privacy"
      },
      {
        "label": "Account sessions",
        "href": "/session"
      },
      {
        "label": "AI controls",
        "href": "/ai-activity"
      },
      {
        "label": "Ask MyAaptha",
        "href": "/help"
      },
      {
        "label": "My reports",
        "href": "/reports"
      }
    ]
  }
];
export const menuMoves = [
  {
    "old": "Dashboard",
    "href": "/dashboard",
    "destination": "Dashboard > Overview"
  },
  {
    "old": "Relationship tree",
    "href": "/relationship-tree",
    "destination": "Relationship tree"
  },
  {
    "old": "Diary & memories",
    "href": "/feed",
    "destination": "Feed > Diary & memories"
  },
  {
    "old": "Following & followers",
    "href": "/following",
    "destination": "Feed > My posts > Following"
  },
  {
    "old": "Messages",
    "href": "/messages",
    "destination": "Messages > Chats"
  },
  {
    "old": "My circles",
    "href": "/circles",
    "destination": "Messages > My circles"
  },
  {
    "old": "My contacts",
    "href": "/contacts",
    "destination": "Messages > My contacts"
  },
  {
    "old": "Life timeline",
    "href": "/timeline",
    "destination": "My life > Life timeline"
  },
  {
    "old": "Money & insights",
    "href": "/finance",
    "destination": "Finance"
  },
  {
    "old": "Health records",
    "href": "/health",
    "destination": "Health"
  },
  {
    "old": "Trust center",
    "href": "/trust",
    "destination": "My profile > Trust center"
  },
  {
    "old": "My profile",
    "href": "/profile",
    "destination": "My profile"
  },
  {
    "old": "Settings",
    "href": "/settings",
    "destination": "Account & tools > Settings"
  },
  {
    "old": "Account sessions",
    "href": "/session",
    "destination": "Account & tools > Account sessions"
  },
  {
    "old": "AI controls",
    "href": "/ai-activity",
    "destination": "Account & tools > AI controls"
  },
  {
    "old": "Ask MyAaptha",
    "href": "/help",
    "destination": "Account & tools > Ask MyAaptha"
  },
  {
    "old": "My reports",
    "href": "/reports",
    "destination": "Account & tools > My reports"
  },
  {
    "old": "Moderation",
    "href": "/moderation",
    "destination": "Administration > Moderation"
  },
  {
    "old": "Security & errors (administrators)",
    "href": "/security-reports",
    "destination": "Administration > Security & errors"
  }
];
export function sectionForPath(path:string){return primaryNavigation.find(section=>section.tabs.some(tab=>path===tab.href||path.startsWith(tab.href+"/")));}
