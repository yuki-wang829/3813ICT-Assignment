# YuxinChat - Phase 1 Documentation

## 1. Project Overview
YuxinChat is a simple chat management web application developed for Phase 1. The project uses Angular for the frontend and Node.js with Express for the server.

The system provides user login and user administration functions. It also allows users, groups and channels to be created and managed. The application stores its data in JSON files on the server.

The main purpose of Phase 1 is to build the basic structure and administration functions of the application.

## 2. Git Repository and Version Control
### 2.1 Repository Layout

The project is separated into a client side and a server side.

The `client` folder contains the Angular frontend. The main pages are stored in `src/app/pages`. These pages include login, dashboard, users, groups and channels. Each page has TypeScript, HTML and CSS files.

The `server` folder contains the Node.js backend. The main server code is in `server.js`. The `data` folder contains three JSON files: `users.json`, `groups.json` and `channels.json`. These files are used to store the application data.

The `phase1.md` file contains the documentation for Phase 1.

### 2.2 Version Control Approach

Git and GitHub are used for version control in this project. I make commits during the development process to save different stages of my work.

I use commit messages to describe the changes I made. This makes it easier to check the development history and go back to an earlier version if there is a problem.

The project is organised into separate client and server folders so the repository is easier to understand and manage.


## 3. Data Structures


The main data in YuxinChat is users, groups and channels. In Phase 1, this data is stored in JSON files on the server.

### 3.1 User

User data is stored in the `users.json` file. Each user is represented as a JSON object.

The user structure contains:

- `id`: A unique number for each user.
- `username`: The username used to log in.
- `password`: The password used to log in.
- `displayName`: The name displayed in the application.
- `email`: The email address of the user.
- `role`: The permission level of the user.

There are three user roles in the system:

- `super-admin`: Has the highest administration permission.
- `group-admin`: Can manage group related functions.
- `user`: A normal user account.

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

### 3.2 Group

Group data is stored in the `groups.json` file. Each group is represented as a JSON object.

The group structure contains:

- `id`: A unique number for each group.
- `name`: The name of the group.
- `description`: A short description about the group.
- `members`: An array containing the usernames of users in the group.

The `members` field is used to connect users with groups. One group can contain multiple users.

Example:

```json
{
  "id": 2,
  "name": "Project Team",
  "description": "Group for project planning and collaboration.",
  "members": [
    "yuxin",
    "groupadmin"
  ]
}
```

### 3.3 Channel

A channel belongs to one group and is used to organise communication between users.

Each channel contains:

- `id` - unique channel ID
- `name` - channel name
- `description` - short description of the channel
- `groupId` - ID of the group that owns the channel
- `members` - usernames of users assigned to the channel

Example:

{
  "id": 4,
  "name": "development",
  "description": "Technical discussion and development updates.",
  "groupId": 2,
  "members": [
    "yuxin",
    "groupadmin"
  ]
}

The `groupId` connects a channel to a group. The `members` array stores the usernames of users who are allowed to participate in the channel.

## 4. REST API


The Angular frontend communicates with the Node.js server using REST API routes.

The server runs on:

`http://localhost:3000`

### 4.1 Login Route

#### POST `/api/login`

**Purpose:**  
This route is used to check the username and password when a user logs in.

**Parameters:**  
The username and password are sent in the request body.

Example:

```json
{
  "username": "yuxin",
  "password": "yuxin666"
}
```

**Return value:**  
If the username and password are correct, the server returns the user information.

Example:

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

If the login details are incorrect, the server returns status code `401` and an error message.

---

### 4.2 User Routes

#### GET `/api/users`

**Purpose:**  
This route gets all users from `users.json`.

**Parameters:**  
No parameters are required.

**Return value:**  
The server returns an array of users.

The password is not returned by this route.

Example:

```json
[
  {
    "id": 1,
    "username": "yuxin",
    "displayName": "Yuxin Wang",
    "email": "yuxin@example.com",
    "role": "super-admin"
  }
]
```

#### POST `/api/users`

**Purpose:**  
This route creates a new user and saves the new user in `users.json`.

**Parameters:**  
The following values are sent in the request body:

- `username`
- `password`
- `displayName`
- `email`
- `role`

Example:

```json
{
  "username": "newuser",
  "password": "password123",
  "displayName": "New User",
  "email": "newuser@example.com",
  "role": "user"
}
```

**Return value:**  
If the user is created successfully, the server returns status code `201` and the new user information.

If a required field is missing, or the username or email already exists, the server returns status code `400` and an error message.

#### DELETE `/api/users/:id`

**Purpose:**  
This route deletes a user using the user ID.

**Parameters:**  
`:id` is the ID of the user that should be deleted.

Example:

`DELETE /api/users/3`

**Return value:**  
If the user is deleted successfully, the server returns:

```json
{
  "message": "User deleted successfully."
}
```

If the user does not exist, the server returns status code `404`.

The main Super Administrator account cannot be deleted.

---

### 4.3 Group Routes

#### GET `/api/groups`

**Purpose:**  
This route gets all groups from `groups.json`.

**Parameters:**  
No parameters are required.

**Return value:**  
The server returns an array of group objects.

#### POST `/api/groups`

**Purpose:**  
This route creates a new group and saves it in `groups.json`.

**Parameters:**  
The following values are sent in the request body:

- `name`
- `description`

Example:

```json
{
  "name": "New Group",
  "description": "A new group for YuxinChat."
}
```

**Return value:**  
If the group is created successfully, the server returns status code `201` and the new group object.

The new group starts with an empty `members` array.

If the group name already exists or required data is missing, the server returns status code `400`.

#### PUT `/api/groups/:id/members`

**Purpose:**  
This route adds or removes a user from a group.

**Parameters:**  
`:id` is the ID of the group.

The request body contains:

- `username`
- `action`

The `action` can be `add` or `remove`.

Example for adding a member:

```json
{
  "username": "user1",
  "action": "add"
}
```

Example for removing a member:

```json
{
  "username": "user1",
  "action": "remove"
}
```

**Return value:**  
The server returns the updated group object.

If the group does not exist, the server returns status code `404`.

If the action is not valid, the server returns status code `400`.

#### DELETE `/api/groups/:id`

**Purpose:**  
This route deletes a group using the group ID.

**Parameters:**  
`:id` is the ID of the group.

Example:

`DELETE /api/groups/3`

**Return value:**  
If the group is deleted successfully, the server returns:

```json
{
  "message": "Group deleted successfully."
}
```

If the group does not exist, the server returns status code `404`.

The `General Community` group cannot be deleted.

---

### 4.4 Channel Routes

The server provides REST API routes for channel management.

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/channels` | Get all channels |
| POST | `/api/channels` | Create a new channel |
| PUT | `/api/channels/:id/members` | Add or remove a user from a channel |
| DELETE | `/api/channels/:id` | Delete a channel |

The GET route is used to load channel information from `channels.json`.

The POST route creates a new channel and saves it to the JSON file.

The PUT route is used when a Super Administrator or Group Administrator adds or removes a user from a channel.

The DELETE route removes a channel from the system. The main `general` channel cannot be deleted.


## 5. Angular Architecture


The frontend of YuxinChat is developed using Angular.

The application is separated into different components for the main pages. Angular routing is used to move between pages.

For Phase 1, some HTTP requests and data interfaces are written inside the components. Separate services and model files are planned for later development if the application becomes larger.

### 5.1 Components

The main Angular components are:

| Component | Purpose |
|---|---|
| `Login` | Allows the user to enter a username and password and log in. |
| `Dashboard` | Shows the main page after login and displays options based on the user's role. |
| `Users` | Allows the Super Administrator to view, create and delete users. |
| `Groups` | Displays groups and allows authorised users to manage groups and group members. |
| `Channels` | Displays channels and allows authorised users to create and delete channels. |
| `Navbar` | A shared navigation component created for the application structure. |

#### Login Component

The Login component is used for basic authentication.

It sends the username and password to:

`POST /api/login`

If the login is successful, the returned user information is saved in `localStorage`.

The user is then redirected to the Dashboard.

#### Dashboard Component

The Dashboard is the main page after login.

It reads the current user from `localStorage` and changes the interface depending on the user's role.

For example:

- Super Administrator can see Users, Groups and Channels.
- Group Administrator can see Groups and Channels.
- Standard User has limited access to Groups and Channels.

#### Users Component

The Users component is used for user administration.

It uses Angular `HttpClient` to communicate with the Node.js server.

The component can:

- Load users from the server.
- Create a new user.
- Delete a user.
- Display the role of each user.

The User Administration page is only available to the Super Administrator.

#### Groups Component

The Groups component is used for group administration.

It can:

- Load groups from the server.
- Create groups.
- Delete groups.
- Add users to a group.
- Remove users from a group.
- Display group members.

The interface changes depending on the current user's role.

#### Channels Component

The Channels component is used for channel administration.

It can:

- Load channels from the server.
- Load group information.
- Create a channel.
- Assign a channel to a group.
- Delete a channel.

Standard Users can view channel information but cannot create or delete channels.

---

### 5.2 Services

For the current Phase 1 prototype, I have not created separate Angular service files.

The components use Angular `HttpClient` directly to send requests to the Express server.

For example:

- Login sends a request to `/api/login`.
- Users sends requests to `/api/users`.
- Groups sends requests to `/api/groups`.
- Channels sends requests to `/api/channels`.

For later development, these HTTP functions can be moved into separate services such as:

- `AuthService`
- `UserService`
- `GroupService`
- `ChannelService`

This would reduce repeated code and make the components easier to manage.

---

### 5.3 Models

The Phase 1 application uses three main data models: User, Group and Channel.

#### User

A user contains:

- id
- username
- password
- displayName
- email
- role

The available roles are:

- `super-admin`
- `group-admin`
- `user`

#### Group

A group contains:

- id
- name
- description
- members

The `members` array stores the usernames of users assigned to the group.

#### Channel

A channel contains:

- id
- name
- description
- groupId
- members

The `groupId` shows which group the channel belongs to. The `members` array stores the usernames of users assigned to that channel.

The data is stored in three server-side JSON files:

- `users.json`
- `groups.json`
- `channels.json`

This simple structure is suitable for the Phase 1 prototype. A database can replace the JSON files in a later development phase.


### 5.4 Routes

Angular routing is defined in `app.routes.ts`.

The main routes are:

| Route | Component | Purpose |
|---|---|---|
| `/login` | Login | Login page |
| `/dashboard` | Dashboard | Main page after login |
| `/users` | Users | User administration |
| `/groups` | Groups | Group administration |
| `/channels` | Channels | Channel administration |

The default route redirects the user to the login page.

If the user enters an invalid route, the application also redirects to the login page.

The Users page also checks the current user's role. If the user is not a Super Administrator, the user is redirected back to the Dashboard.

---

### 5.5 Angular Communication with the Server

The Angular frontend communicates with the Node.js and Express backend using HTTP requests.

The basic structure is:

```text
Angular Component
       |
       | HTTP Request
       v
Express Server
       |
       v
JSON Data File
```

For example, when a new group is created:

1. The user enters the group information in the Groups page.
2. Angular sends a POST request to `/api/groups`.
3. The Express server receives the request.
4. The server adds the new group to `groups.json`.
5. The server returns the new group to Angular.
6. Angular updates the page.

This structure keeps the frontend interface and server-side data storage separated.


## 6. Local Storage and Authentication

YuxinChat uses local storage to remember the currently logged in user.

When the user enters a correct username and password, the Angular application sends the login information to the Node.js server. The server checks the user information in `users.json`.

If the login is successful, the returned user information is stored in local storage using the key `currentUser`.

Example:

```typescript
localStorage.setItem(
  'currentUser',
  JSON.stringify(response.user)
);
```

Other pages can read this information to check the current user and their role.

Example:

```typescript
const storedUser = localStorage.getItem('currentUser');
```

The application uses the user's role to control access to different administration functions.

The three roles are:

- `super-admin`
- `group-admin`
- `user`

When the user logs out, the `currentUser` data is removed from local storage.

Example:

```typescript
localStorage.removeItem('currentUser');
```

After logout, the user is redirected to the login page.

This means the application does not keep the logged in user information after logout.
## 7. JSON Data Storage

YuxinChat stores the main application data in JSON files on the Node.js server.

The three JSON data files are:

- `users.json` - stores user information.
- `groups.json` - stores group information and group members.
- `channels.json` - stores channel information.

The files are stored inside the `server/data` folder.

### 7.1 Reading JSON Data

The server uses the `readJsonFile()` function to read data from a JSON file.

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

`fs.readFileSync()` reads the file and `JSON.parse()` converts the JSON text into JavaScript data.

The server uses this function when it needs user, group or channel data.

### 7.2 Writing JSON Data

The server uses the `writeJsonFile()` function to save data.

```javascript
function writeJsonFile(filePath, data) {
  fs.writeFileSync(
    filePath,
    JSON.stringify(data, null, 2),
    'utf8'
  );
}
```

`JSON.stringify()` converts the JavaScript data into JSON format and `fs.writeFileSync()` saves it into the JSON file.

The JSON file is updated when data is changed. For example, when:

- A user is created or deleted.
- A group is created or deleted.
- A user is added to or removed from a group.
- A channel is created or deleted.

This means the data is stored on the server and is still available after the server is restarted.

### 7.3 Data Storage Structure

The server data structure is:

```text
server/
├── server.js
└── data/
    ├── users.json
    ├── groups.json
    └── channels.json
```

The Angular frontend does not directly change these JSON files. It sends HTTP requests to the Node.js server, and the server reads or updates the JSON files.
---

## 8. Website Design

The YuxinChat interface was designed to be simple and consistent so that users can easily understand the administration system.

The main pages use the same navigation bar, sidebar, colours, buttons and card layout. This helps users move between different parts of the application without learning a new layout for each page.

### 8.1 Login Page

The Login page is the starting page of YuxinChat.

It contains:

- YuxinChat application name
- Username input
- Password input
- Login button
- Error message for incorrect login details

The page uses a simple layout because the main purpose is to allow the user to log in quickly.

### 8.2 Dashboard

The Dashboard is the main page after a successful login.

It contains:

- Current user's name and role
- Navigation sidebar
- User, group and channel information
- Links to the administration pages
- Logout button

The available management options depend on the role of the logged-in user.

### 8.3 User Administration Page

The User Administration page is mainly designed for the Super Administrator.

It allows the Super Administrator to:

- View existing users
- Create a new user
- Select a user role
- Delete a user

The primary Super Administrator account cannot be deleted.

### 8.4 Group Administration Page

The Group Administration page is used to manage YuxinChat groups.

It allows authorised users to:

- View groups
- Create groups
- View group members
- Add users to groups
- Remove users from groups
- Delete groups

The General Community group is protected from deletion.

### 8.5 Channel Administration Page

The Channel Administration page displays channels under their assigned groups.

Authorised users can:

- View channels
- Create a channel
- Select the group for a channel
- Delete a channel

Standard users can view channel information but do not have the same administration permissions.

### 8.6 Design Consistency

The pages use a consistent visual design throughout the application.

The main design choices include:

- Blue and white colour scheme
- Consistent top navigation bar
- Consistent sidebar navigation
- Cards for separating information
- Clear buttons for administration actions
- Success and error messages for user feedback
- Responsive layouts for smaller screens

This design keeps the Phase 1 prototype simple and makes the main administration functions easy to find.