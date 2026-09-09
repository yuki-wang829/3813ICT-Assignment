# September 2026 development update

See [修改说明与完成计划](docs/修改说明与完成计划.md) for the tested Phase 1 corrections, startup instructions, rubric and schedule. [Phase2.md](Phase2.md) is a working baseline, not a final submission. The original phase1.md records the submitted design and contains superseded account-creation behavior.

# YuxinChat

YuxinChat is a simple chat administration system developed for the 3813ICT assignment.

This repository contains the Phase 1 implementation of the project. The application uses Angular for the client side and Node.js with Express for the server side.

## Project Structure

The project is divided into two main parts:

- `client/` - Angular frontend application
- `server/` - Node.js and Express backend server
- `server/data/` - JSON files used to store users, groups and channels
- `phase1.md` - Phase 1 project documentation

## Main Features

The Phase 1 application includes:

- User login
- User roles
- User management
- Group management
- Channel management
- Add and remove group members
- Add and remove channel members
- JSON data storage
- Communication between Angular and the Express server

The system supports three user roles:

- Super Administrator
- Group Administrator
- Standard User

Different roles have different levels of access to the administration functions.

## Running the Server

Open a terminal and go to the server folder:

```bash
cd server
```

Install the required packages:

```bash
npm install
```

Start the server:

```bash
node server.js
```

The server runs on:

```text
http://localhost:3000
```

## Running the Client

Open another terminal and go to the client folder:

```bash
cd client
```

Install the required packages:

```bash
npm install
```

Start the Angular application:

```bash
ng serve
```

The client runs on:

```text
http://localhost:4200
```

## Test Accounts

The following accounts can be used to test the different user roles.

### Super Administrator

- Username: `yuxin`
- Password: `yuxin666`

### Group Administrator

- Username: `groupadmin`
- Password: `group123`

### Standard User

- Username: `user1`
- Password: `user123`

## Data Storage

Phase 1 uses JSON files for simple server-side data storage.

The files are located in:

```text
server/data/
```

The main data files are:

- `users.json`
- `groups.json`
- `channels.json`

## Phase 1 Documentation

More information about the project structure, data structures, Angular architecture, server communication and authentication is available in:

```text
phase1.md
```