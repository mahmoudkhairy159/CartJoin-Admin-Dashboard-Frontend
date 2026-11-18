# CartJoin dashboard core

The Admin repository owns the Angular 22 source for all three dashboard applications. Entry points cover URL query parsing and language changes, list requests, route focus and saved views. Tenant header scoping is an Admin adapter.

For a release, increment the package version and run `npm pack --pack-destination ../../vendor` from this directory after installing the Admin workspace dependencies. Copy the same tarball to the Tenant and Vendor `vendor/` directories, update each application's file dependency and refresh its tracked lockfiles. Each dashboard can then be built independently.
