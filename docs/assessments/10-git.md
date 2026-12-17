# Assessment 10 · Git collaboration

1. Create the GitHub repository and push main with the initial foundation commit.
2. In repository Settings → Rules or Branches, configure main protection (require pull requests and passing Phase 1 checks; prevent force pushes and deletion). Enable a required review if a reviewer is available. GitHub plan limitations may apply, so record actual settings.
3. Create assessment issues using the supplied issue template.
4. For Phase 2, create a feature branch:

```powershell
git switch -c feature/auth-authorization
# After implementing and testing phase 2:
git add .
git commit -m "Implement authentication and resource authorization"
git push -u origin feature/auth-authorization
```

5. Open a pull request, link the issue, attach test evidence and request review. Merge after required checks.
6. For migration changes, review SQL, test a clean database and upgrade path, and preserve applied migration files.
7. After verified Phase 1 installation and the initial push, tag the release:

```powershell
git tag -a v0.1.0 -m "PropertySphere Phase 1 foundation"
git push origin v0.1.0
```

Assessment evidence still to collect: GitHub repository URL, successful Actions run, actual branch-protection screenshot, linked issue, reviewed PR, release tag. This package includes the initial workflow and templates. It does not claim any remote GitHub operation has been performed.
