> **2026-09-09 correction:** This document preserves the submitted Phase 1 design. Account creation and group membership sections below are superseded by [the tested Phase 1 corrections](docs/Phase1-corrections.md): users register themselves and must request administrator approval to join a group.

# YuxinChat - Phase 1 Documentation

**Name:** Yuxin Wang  
**Student Number:** s5415967
**Workshop Time:** Wednesday 3:00 PM
**GitHub Repository:** https://github.com/yuki-wang829/3813ICT-Assignment

---

# 1. Project Overview

YuxinChat is a full stack chat application developed for the 3813ICT Full Stack Development assignment.

The application uses Angular for the frontend and Node.js with Express for the server. Phase 1 focuses on the basic application structure, authentication, user administration, group administration, channel administration, permission levels, server communication and persistent JSON data storage.

The application currently supports three user roles:

- Super Administrator
- Group Administrator
- Standard User

Users can log in using a username and password. After login, the application displays different functions depending on the permission level of the current user.

The Super Administrator has full administration access to users, groups and channels. The Group Administrator can manage groups and channels. Standard Users have limited access and can view available group and channel information.

Users, groups and channels are stored in JSON files on the Node.js server during Phase 1. The Angular frontend communicates with the Express server using HTTP requests.

The Phase 1 prototype provides the main structure for the YuxinChat application and will be extended in Phase 2.

---

# 2. Git Repository and Version Control Strategy

Git and GitHub are used for version control during the development of YuxinChat.

## 2.1 Repository Structure
## 2.1 Repository Structure

The project is separated into a client side and a server side.

```text
3813ICT-Assignment/
│
├── client/
│   └── src/
│       └── app/
│           ├── app.config.ts
│           ├── app.routes.ts
│           ├── app.ts
│           ├── app.html
│           │
│           └── pages/
│               ├── login/
│               ├── dashboard/
│               ├── users/
│               ├── groups/
│               └── channels/
│
├── server/
│   ├── server.js
│   │
│   └── data/
│       ├── users.json
│       ├── groups.json
│       └── channels.json
│
├── docs/
│   └── storyboards/
│       ├── login.png
│       ├── dashboard.png
│       ├── users.png
│       ├── groups.png
│       └── channel.png
│
├── README.md
└── phase1.md
```

The `client` folder contains the Angular frontend.

The `server` folder contains the Node.js and Express backend.

The `server/data` folder contains the JSON files used for persistent Phase 1 data storage.

The `docs/storyboards` folder contains the low-fidelity interface designs.

The `phase1.md` file contains the Phase 1 design and development documentation.

---

## 2.2 Git Usage Strategy

Git commits are made during different stages of development instead of creating only one final commit.

A commit is normally made after an important feature has been implemented and tested.

Examples of development stages include:

- Initial Angular project setup
- Login functionality
- Dashboard interface
- User administration
- Group administration
- Channel administration
- Group member management
- Channel member management
- Server-side JSON persistence
- Documentation and storyboard updates

Commit messages are written to describe the main change made in each development stage.

The repository is pushed to GitHub regularly so that the development history is recorded.

---

## 2.3 Branching Strategy

This Phase 1 project is an individual project, so the `main` branch is used as the main development branch.

Changes are tested before being committed and pushed to GitHub.

For larger features in future development, separate feature branches could be created and merged into `main` after testing.

---

# 3. Specifications and Requirements

## 3.1 Functional Requirements

The following functional requirements are implemented or planned as part of the YuxinChat Phase 1 prototype.

| ID | Functional Requirement |
|---|---|
| FR1 | The system must allow a user to log in using a username and password. |
| FR2 | The system must support Super Administrator, Group Administrator and Standard User permission levels. |
| FR3 | The interface must change depending on the permission level of the logged-in user. |
| FR4 | The Super Administrator must be able to view registered users. |
| FR5 | The Super Administrator must be able to create new user accounts. |
| FR6 | The Super Administrator must be able to delete user accounts. |
| FR7 | Authorised administrators must be able to create groups. |
| FR8 | Authorised administrators must be able to delete groups. |
| FR9 | Users must be able to be added to groups. |
| FR10 | Users must be able to be removed from groups. |
| FR11 | Authorised administrators must be able to create channels. |
| FR12 | Each channel must belong to one group. |
| FR13 | Authorised administrators must be able to delete channels. |
| FR14 | Group members must be able to be added to channels belonging to their group. |
| FR15 | Channel members must be able to be removed from channels. |
| FR16 | Standard Users must be able to view available group and channel information. |
| FR17 | Users, groups and channels must be stored persistently in server-side JSON files during Phase 1. |
| FR18 | The system must allow the logged-in user to log out. |

---

## 3.2 User Permission Levels

YuxinChat contains three permission levels.

### Super Administrator

The Super Administrator has the highest permission level.

The Super Administrator can:

- Log in
- View the Dashboard
- View users
- Create users
- Delete users
- Create groups
- Delete groups
- Add users to groups
- Remove users from groups
- Create channels
- Delete channels
- Add users to channels
- Remove users from channels

The primary Super Administrator account is protected and cannot be deleted.

### Group Administrator

The Group Administrator can:

- Log in
- View the Dashboard
- View groups
- Manage group membership
- View channels
- Manage channels
- Manage channel membership

The Group Administrator does not have access to User Administration.

### Standard User

The Standard User has limited permissions.

The Standard User can:

- Log in
- View the Dashboard
- View available groups
- View group members
- View available channels
- View channel information

Standard Users do not have the same administration controls as administrators.

---

## 3.3 Assumptions

The following assumptions are used in Phase 1:

- Each username must be unique.
- Each email address must be unique.
- Each user has one permission level.
- Each group can contain multiple users.
- A user can belong to multiple groups.
- Each group can contain multiple channels.
- Each channel belongs to one group.
- A channel can contain multiple members.
- A user must belong to a group before being added to a channel in that group.
- The primary Super Administrator account cannot be deleted.
- The General Community group cannot be deleted.
- The main `general` channel in the General Community group cannot be deleted.
- Phase 1 uses server-side JSON files instead of MongoDB.
- Authentication in Phase 1 uses a basic username and password.
- Phase 1 focuses mainly on the administration prototype and application structure.
- MongoDB and real-time chat functionality using Socket.IO will be introduced in later development.

---

# 4. Data Structures

The main data structures used in YuxinChat are:

1. User
2. Group
3. Channel

During Phase 1, these structures are stored in JSON files on the Node.js server.

---

## 4.1 User Data Structure

User information is stored in:

```text
server/data/users.json
```

Each user contains:

- `id` - unique user ID
- `username` - username used for login
- `password` - password used for login
- `displayName` - name displayed in the application
- `email` - email address
- `role` - permission level

Example:

```json
{
  "id": 1,
  "username": "yuxin",
  "password": "yuxin666",
  "displayName": "Yuxin Wang",
  "email": "yuxin@example.com",
  "role": "super-admin"
}
```

The available roles are:

```text
super-admin
group-admin
user
```

---

## 4.2 Group Data Structure

Group information is stored in:

```text
server/data/groups.json
```

Each group contains:

- `id` - unique group ID
- `name` - group name
- `description` - group description
- `members` - array of usernames belonging to the group

Example:

```json
{
  "id": 2,
  "name": "Project Team",
  "description": "Group for project planning and collaboration.",
  "members": [
    "yuxin",
    "groupadmin",
    "user1"
  ]
}
```

The `members` array connects users with groups.

---

## 4.3 Channel Data Structure

Channel information is stored in:

```text
server/data/channels.json
```

Each channel contains:

- `id` - unique channel ID
- `name` - channel name
- `description` - channel description
- `groupId` - ID of the group that owns the channel
- `members` - usernames assigned to the channel

Example:

```json
{
  "id": 4,
  "name": "development",
  "description": "Technical discussion and development updates.",
  "groupId": 2,
  "members": [
    "yuxin"
  ]
}
```

The `groupId` connects the channel with its parent group.

The `members` array stores users who are members of the channel.

---

## 4.4 Data Relationships

The main relationship between the data structures is:

```text
USER
  |
  | belongs to
  v
GROUP
  |
  | contains
  v
CHANNEL
```

A user can belong to multiple groups.

A group can contain multiple users.

A group can contain multiple channels.

Each channel belongs to one group.

A channel can contain members from its parent group.

---

# 5. Angular Architecture

The frontend of YuxinChat is developed using Angular.

The application is separated into different page components and Angular routing is used to navigate between the pages.

---

## 5.1 Angular Components

The main Angular components are:

| Component | Purpose |
|---|---|
| `Login` | Provides username and password authentication |
| `Dashboard` | Main page displayed after login |
| `Users` | Provides user administration |
| `Groups` | Provides group and group member management |
| `Channels` | Provides channel and channel member management |

---

## 5.2 Login Component

The Login component allows the user to enter a username and password.

The component sends the login information to:

```text
POST /api/login
```

If the login information is correct, the server returns the user information.

Angular then stores the returned user in `localStorage`.

Example:

```typescript
localStorage.setItem(
  'currentUser',
  JSON.stringify(response.user)
);
```

After successful login, the user is redirected to:

```text
/dashboard
```

If the username or password is incorrect, an error message is displayed.

The Login page also contains a Remember Me option.

---

## 5.3 Dashboard Component

The Dashboard is the main page displayed after successful login.

The Dashboard reads the current user from:

```text
localStorage
```

The interface changes depending on the role of the current user.

For example:

### Super Administrator

The Dashboard displays:

- Users
- Groups
- Channels

### Group Administrator

The Dashboard displays:

- Groups
- Channels

### Standard User

The Dashboard provides limited access to:

- Groups
- Channels

The Dashboard also displays the current user's name and role.

A logout button is available from the top navigation area.

---

## 5.4 Users Component

The Users component provides User Administration.

This page is restricted to the Super Administrator.

The component can:

- Request users from the server
- Display registered users
- Create a new user
- Assign a permission level
- Check duplicate usernames
- Check duplicate email addresses
- Delete users

The component communicates with:

```text
GET /api/users
POST /api/users
DELETE /api/users/:id
```

The primary Super Administrator account cannot be deleted.

If a Group Administrator or Standard User attempts to access `/users`, the application redirects them to the Dashboard.

---

## 5.5 Groups Component

The Groups component provides group management.

The component can:

- Load groups from the server
- Load users
- Display groups
- Display group members
- Create groups
- Delete groups
- Add users to groups
- Remove users from groups

The component communicates with:

```text
GET /api/groups
POST /api/groups
PUT /api/groups/:id/members
DELETE /api/groups/:id
```

The General Community group is protected from deletion.

When a user is removed from a group, the server also removes that user from channels belonging to that group.

---

## 5.6 Channels Component

The Channels component provides channel management.

The component can:

- Load channels
- Load groups
- Load users
- Display channels by group
- Create channels
- Delete channels
- Display channel members
- Add users to channels
- Remove users from channels

The component communicates with:

```text
GET /api/channels
POST /api/channels
PUT /api/channels/:id/members
DELETE /api/channels/:id
```

Each channel belongs to one group.

Only users who already belong to the parent group can be added to that group's channels.

The main `general` channel in the General Community group cannot be deleted.

---

## 5.7 Angular Services

For the current Phase 1 implementation, the components communicate with the server using Angular `HttpClient`.

For example:

```typescript
this.http.get<ChatUser[]>(
  'http://localhost:3000/api/users'
);
```

Separate Angular service files have not been created for the current Phase 1 prototype.

As the application becomes larger, HTTP functionality could be moved into services such as:

```text
AuthService
UserService
GroupService
ChannelService
```

This would allow the HTTP logic to be reused by multiple components.

---

## 5.8 Angular Models

The main models used by the application are:

```text
User
Group
Channel
```

For Phase 1, TypeScript interfaces are defined inside the components where they are required.

For example:

```typescript
interface ChatUser {
  id: number;
  username: string;
  email: string;
  role: UserRole;
  displayName: string;
}
```

Separate model files could be introduced later if the application becomes larger.

---

## 5.9 Angular Routes

Angular routing is defined in:

```text
app.routes.ts
```

The current routes are:

| Route | Component | Purpose |
|---|---|---|
| `/login` | Login | User login |
| `/dashboard` | Dashboard | Main page after login |
| `/users` | Users | User Administration |
| `/groups` | Groups | Group Administration |
| `/channels` | Channels | Channel Administration |

The default route:

```text
/
```

redirects to:

```text
/login
```

Unknown routes also redirect to the Login page.

---

## 5.10 Client and Server Communication

Angular communicates with the Express backend using HTTP requests.

The basic communication structure is:

```text
Angular Component
       |
       | HTTP Request
       v
Express Server
       |
       | Read / Write
       v
JSON Data File
```

For example, when an administrator creates a new group:

```text
Administrator
      |
      v
Groups Component
      |
      | POST /api/groups
      v
Express Server
      |
      | Read groups.json
      | Add new group
      | Write groups.json
      v
groups.json
      |
      v
Updated Group returned to Angular
```

This allows data to remain available after the browser or server is restarted.

---

# 6. Server Architecture and Endpoints

The backend of YuxinChat is developed using:

- Node.js
- Express
- CORS
- Node.js File System module (`fs`)

The server runs on:

```text
http://localhost:3000
```

The server provides REST API endpoints for login, users, groups and channels.

---

## 6.1 Login Endpoint

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/login` | Check username and password |

Example request:

```json
{
  "username": "yuxin",
  "password": "yuxin666"
}
```

If the username and password are correct, the server returns:

```json
{
  "success": true,
  "user": {
    "id": 1,
    "username": "yuxin",
    "displayName": "Yuxin Wang",
    "email": "yuxin@example.com",
    "role": "super-admin"
  }
}
```

The password is not returned to the Angular client.

If the login information is incorrect, the server returns HTTP status:

```text
401 Unauthorized
```

---

## 6.2 User Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/users` | Get all registered users |
| POST | `/api/users` | Create a new user |
| DELETE | `/api/users/:id` | Delete a user |

### GET `/api/users`

Returns registered users without their passwords.

### POST `/api/users`

Creates a new user.

The server checks:

- Required fields
- Duplicate usernames
- Duplicate email addresses

### DELETE `/api/users/:id`

Deletes a user using their ID.

The primary Super Administrator account cannot be deleted.

When a user is deleted, the server also removes the username from group and channel membership data.

---

## 6.3 Group Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/groups` | Get all groups |
| POST | `/api/groups` | Create a new group |
| PUT | `/api/groups/:id/members` | Add or remove a group member |
| DELETE | `/api/groups/:id` | Delete a group |

### POST `/api/groups`

Creates a new group with:

```text
id
name
description
members
```

A newly created group starts with an empty members array.

### PUT `/api/groups/:id/members`

Adds or removes a user from a group.

Example request:

```json
{
  "username": "user1",
  "action": "add"
}
```

To remove a member:

```json
{
  "username": "user1",
  "action": "remove"
}
```

When a user is removed from a group, the user is also removed from channels belonging to that group.

### DELETE `/api/groups/:id`

Deletes a group.

The General Community group cannot be deleted.

When a group is deleted, channels belonging to that group are also removed.

---

## 6.4 Channel Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/channels` | Get all channels |
| POST | `/api/channels` | Create a new channel |
| PUT | `/api/channels/:id/members` | Add or remove a channel member |
| DELETE | `/api/channels/:id` | Delete a channel |

### POST `/api/channels`

Creates a new channel.

The new channel contains:

```text
id
name
description
groupId
members
```

A newly created channel starts with:

```json
"members": []
```

### PUT `/api/channels/:id/members`

Adds or removes a channel member.

Only users belonging to the parent group are available to be added to the channel through the application interface.

### DELETE `/api/channels/:id`

Deletes a channel.

The main `general` channel belonging to General Community is protected and cannot be deleted.

---

## 6.5 Server Data Consistency

The Express server keeps related JSON data consistent when information changes.

The current server handles the following relationships:

- Deleting a user also removes the user from groups.
- Deleting a user also removes the user from channels.
- Removing a user from a group also removes the user from channels belonging to that group.
- Deleting a group also removes channels belonging to that group.

This prevents old membership information from remaining in the JSON files.

---

# 7. Authentication and Local Storage

YuxinChat uses basic username and password authentication during Phase 1.

When the user enters login information, Angular sends it to:

```text
POST /api/login
```

The Express server checks the username and password against:

```text
server/data/users.json
```

If authentication is successful, Angular stores the returned user information using:

```typescript
localStorage.setItem(
  'currentUser',
  JSON.stringify(response.user)
);
```

The stored information contains:

```text
id
username
displayName
email
role
```

The password is not stored in `currentUser`.

Other components can read the current user using:

```typescript
const storedUser =
  localStorage.getItem('currentUser');
```

The user's role is then used to control the available interface options.

When the user logs out:

```typescript
localStorage.removeItem(
  'currentUser'
);
```

The application redirects the user to:

```text
/login
```

---

# 8. Persistent JSON Data Storage

Phase 1 uses JSON files for server-side persistent storage.

The files are:

```text
server/data/users.json
server/data/groups.json
server/data/channels.json
```

---

## 8.1 Reading JSON Data

The server uses the Node.js `fs` module to read JSON files.

```javascript
function readJsonFile(filePath) {
  try {
    const data = fs.readFileSync(
      filePath,
      'utf8'
    );

    if (!data.trim()) {
      return [];
    }

    return JSON.parse(data);

  } catch (error) {

    console.error(
      'Error reading JSON file:',
      error
    );

    return [];
  }
}
```

`fs.readFileSync()` reads the file.

`JSON.parse()` converts the JSON text into JavaScript data.

---

## 8.2 Writing JSON Data

The server uses:

```javascript
function writeJsonFile(filePath, data) {
  fs.writeFileSync(
    filePath,
    JSON.stringify(data, null, 2),
    'utf8'
  );
}
```

`JSON.stringify()` converts the JavaScript data into JSON.

`fs.writeFileSync()` saves the updated information to the file.

---

## 8.3 Persistent Data Operations

The JSON files are updated when:

- A user is created
- A user is deleted
- A group is created
- A group is deleted
- A user is added to a group
- A user is removed from a group
- A channel is created
- A channel is deleted
- A user is added to a channel
- A user is removed from a channel

Because the data is written to files on the server, it remains available after the server is restarted.

---

# 9. Design Documents and Storyboards

The Phase 1 interface was planned using low-fidelity black-and-white wireframes.

The storyboards show the main layout, navigation, forms and administration areas before the final visual styling is applied.

The implemented Angular prototype follows the same general structure as these designs.

---

## 9.1 Login Page Storyboard

![Login Page Storyboard](docs/storyboards/login.png)
The Login page uses a two-section desktop layout.

The left side contains:

- YuxinChat branding
- Application description
- Main system features
- Phase 1 test account information

The right side contains:

- Username input
- Password input
- Remember Me option
- Login button
- Login information area

The main user flow is:

```text
Enter Username and Password
            |
            v
         Login
            |
            v
Authentication Request
            |
      +-----+-----+
      |           |
   Success      Failed
      |           |
      v           v
 Dashboard    Error Message
```

---

## 9.2 Dashboard Storyboard

![Dashboard Storyboard](docs/storyboards/dashboard.png)

The Dashboard is the main page displayed after login.

The design contains:

- YuxinChat branding
- Current user information
- Logout button
- Sidebar navigation
- User information
- Group information
- Administration tools

For a Super Administrator, the navigation provides access to:

```text
Dashboard
Users
Groups
Channels
```

The available options change depending on the user's permission level.

---

## 9.3 User Administration Storyboard

![Users Page Storyboard](docs/storyboards/users.png)
The User Administration page is designed for the Super Administrator.

The page contains:

### Create User Area

The administrator can enter:

- Display Name
- Username
- Email
- Permission Level

The administrator can then select:

```text
Create User
```

### User Directory

The user directory displays registered users and their information.

The Super Administrator can delete user accounts.

The primary Super Administrator account is protected from deletion.

---

## 9.4 Group Administration Storyboard

![Groups Page Storyboard](docs/storyboards/groups.png)
The Group Administration page provides group and group member management.

The page contains:

### Create Group

The administrator enters:

- Group Name
- Description

and selects:

```text
Create Group
```

### Existing Groups

Existing groups display:

- Group name
- Description
- Number of members
- Group members

Authorised administrators can:

- Add members
- Remove members
- Delete groups

The General Community group is protected from deletion.

---

## 9.5 Channel Administration Storyboard

![Channels Page Storyboard](docs/storyboards/channel.png)
The Channel Administration page provides channel and channel member management.

### Create Channel

The administrator enters:

- Channel Name
- Description
- Group

and selects:

```text
Create Channel
```

### Channels by Group

Channels are displayed under their related groups.

Each channel displays:

- Channel name
- Description
- Group
- Members

Authorised administrators can:

- Add channel members
- Remove channel members
- Delete channels

Only users who belong to the parent group can be assigned to channels in that group.

The main `general` channel in the General Community group cannot be deleted.

---

## 9.6 Responsive Design Methodology

YuxinChat uses responsive CSS so that the interface can adjust to different screen sizes.

The desktop storyboards show the main large-screen layout.

The implemented Angular pages use CSS media queries to adapt the interface when the screen becomes smaller.

The main responsive design decisions are:

- Desktop pages use a sidebar and a wide main content area.
- Forms use multiple columns when enough screen width is available.
- On smaller screens, form fields move into fewer columns or a single column.
- Administration cards can stack vertically.
- Tables and content areas are adjusted for smaller screens.
- Navigation becomes more compact on smaller screens.
- Buttons and inputs can use more of the available screen width.
- Text and content remain readable without depending on the desktop layout.

The project includes responsive breakpoints such as:

```css
@media (max-width: 800px)
```

and:

```css
@media (max-width: 620px)
```

This allows the same Angular application to support desktop and smaller screen layouts.

---

## 9.7 Design Consistency

The Dashboard, Users, Groups and Channels pages use a consistent administration interface.

Common design elements include:

- YuxinChat branding
- Top navigation
- Current user information
- Logout button
- Sidebar navigation
- Page headings
- Cards
- Forms
- Buttons
- User role information
- Success messages
- Error messages

Using the same layout and design style across the application makes the system easier to understand and navigate.

---

# 10. Phase 1 Testing

The Phase 1 prototype was tested using the three different permission levels.

## 10.1 Login Testing

The following login behaviour was tested:

- Correct username and password allows login.
- Incorrect username or password displays an error.
- Empty username or password displays an error.
- Successful login redirects to the Dashboard.
- Logout removes the current user and returns to Login.

---

## 10.2 Super Administrator Testing

The Super Administrator was tested for:

- User Administration access
- Creating users
- Duplicate username validation
- Duplicate email validation
- Deleting users
- Protection of the primary Super Administrator
- Creating groups
- Deleting groups
- Adding group members
- Removing group members
- Creating channels
- Deleting channels
- Adding channel members
- Removing channel members

These functions were tested successfully.

---

## 10.3 Group Administrator Testing

The Group Administrator was tested for:

- Dashboard access
- No User Administration access
- Group access
- Group member management
- Channel access
- Channel member management

The role restrictions were tested successfully.

---

## 10.4 Standard User Testing

The Standard User was tested for:

- Dashboard access
- No User Administration access
- Viewing groups
- Viewing group information
- Viewing channels
- No administrator management controls

The role restrictions were tested successfully.

---

## 10.5 Persistent Data Testing

Server-side JSON persistence was tested by:

1. Creating or changing data through the Angular interface.
2. Checking the related JSON file.
3. Restarting the server.
4. Reloading the Angular application.
5. Confirming that the updated information was still available.

The Phase 1 JSON persistence functions correctly.

---

# 11. Phase 1 Summary

The YuxinChat Phase 1 prototype provides the basic structure of the full stack chat application.

The current prototype includes:

- Angular frontend
- Node.js and Express backend
- Username and password authentication
- Super Administrator role
- Group Administrator role
- Standard User role
- Role-based interface
- User Administration
- User creation
- User deletion
- Group Administration
- Group creation
- Group deletion
- Group member management
- Channel Administration
- Channel creation
- Channel deletion
- Channel member management
- Angular routing
- Angular `HttpClient` communication
- Server-side JSON storage
- Persistent user data
- Persistent group data
- Persistent channel data
- Low-fidelity interface storyboards
- Responsive interface design
- Phase 1 testing

The Phase 1 prototype provides the foundation for the later development of YuxinChat.

Phase 2 can extend this structure with MongoDB, Socket.IO, real-time chat communication and the remaining full chat application functionality.