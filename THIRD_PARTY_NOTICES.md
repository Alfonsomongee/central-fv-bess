# Third-party notices

Software under its own licence. Data sources are listed in `docs/DATA_LICENSES.md`.

## ANDES and kvxopt (GPL-3.0-or-later)
The optional extra `vega[dynamics]` installs [ANDES](https://github.com/CURENT/andes) for the RMS
dynamic simulation, imported only when an event is requested, and ANDES depends on [kvxopt](https://github.com/sanurielf/kvxopt). Both are licensed
GPL-3.0-or-later. Neither is included in this repository; they are installed from PyPI. The code of
this project is Apache-2.0, but a distribution that combines it with these libraries must comply
with the GPLv3. See `docs/adr/0028-licencias-de-datos-y-frontera-del-codigo.md`.

## NREL BLAST-Lite (BSD-3-Clause)
`engine/vega/bess/degradation.py` ports equations, coefficients and the state-update scheme of the
`Lfp_Gr_250AhPrismatic` model from [BLAST-Lite](https://github.com/NatLabRockies/BLAST-Lite).
The names of the copyright holder and its contributors are not used to endorse this project.

```text
Copyright (c) 2023, Alliance for Energy Innovation, LLC
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```
