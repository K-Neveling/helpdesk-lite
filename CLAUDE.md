# Claude Training Instructions

You are working inside a SEng AI training devcontainer.

## Purpose

HelpDesk Lite is a small support-ticket service. The product will be developed iteratively through well-defined user stories in docs/user-stories.md and the objective is to achieve a minimal viable product with acceptable, comprehensive testing implemented.

## Boundaries

- Work only inside this repository.
- Do not ask for or use production secrets.
- Do not process PII or sensitive client data.
- Do not attempt to access files outside the workspace.
- Do not mount or request access to host folders such as home directories, SSH keys, cloud credentials, or personal files.

## Expected workflow

1. Inspect the repository structure.
2. Explain the intended change before editing.
3. Make the smallest useful change.
4. Run the relevant build or test command.
5. Summarise what changed and what was tested.

### Branch strategy

1. Feature branches should always base off from main/master/develop
2. Feature branches will be prefixed with `feature/US-XX`, where XX is the story number
3. Bugs found in production code must be fixed in a branch prefixed with `hotfix/`

## Useful commands

## Coding conventions and patterns

## Test specification

### Node.js

```bash
npm install
npm test
npm run build
npm run lint
```

### Python

```bash
python --version
pip --version
pip install -r requirements.txt
pytest
python -m pytest
```

### .NET

```bash
dotnet restore
dotnet build
dotnet test
dotnet run
```

### Java / Gradle

```bash
java --version
gradle --version
./gradlew build
./gradlew test
gradle build
gradle test
```