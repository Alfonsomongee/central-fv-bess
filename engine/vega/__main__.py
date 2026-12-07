"""Allows ``python -m vega``: the console-script launcher can be blocked by Smart App Control."""

import sys

from vega.cli import main

sys.exit(main())
