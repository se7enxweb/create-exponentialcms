# The target directory and the install

```sh
npx github:se7enxweb/create-exponentialcms my-site --sdk-source github   # or --dir my-site
npx github:se7enxweb/create-exponentialcms apps/web --sdk-source github --install
```

- The directory is created when it is missing. One that exists must be **empty** (a lone `.git` directory is fine, as
  `git init` leaves it); otherwise the wizard stops with exit code 2 and writes nothing.
- It must not be a **symbolic link**, and no part of it may be `..`. Every file is created exclusively: never over a
  file, never through a link, never outside the directory.
- The app's package name is the directory's last part, lowercased, with other characters turned into `-`.
- Default: `my-exponential-app`.

`--install` runs the package manager's install in the new directory after writing (`--no-install` skips it). Without
a terminal or with `--yes` the default is not to install; the wizard prints the command instead. `--codegen` runs the
generator only after an install.
