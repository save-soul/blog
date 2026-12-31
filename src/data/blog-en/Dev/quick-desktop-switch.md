---
title: A One-Key Screen Switcher (For When You Need to Look Busy)
pubDatetime: 2025-06-30T20:49:00+08:00
description: Slacking off is the worker's playful resistance to having surplus value squeezed out of them — the history of office work is a history of slacking off 🐶. When the boss walks by, a keyboard shortcut helps, but a single key is even handier. So I built a one-key screen switcher for Windows with robotgo.
category: Development
slug: quick-desktop-switch
tags:
  - Slacking Off
  - Go
  - Automation
---

Slacking off is the worker's playful resistance to having surplus value squeezed out of them — the history of office work is a history of slacking off 🐶.

When the boss walks by and you need to switch screens in a hurry, a keyboard shortcut does the job, but a single keypress is even more convenient. So I used `robotgo` to build a one-key screen switcher for Windows.

Since I'm not familiar with macOS or Linux desktop shortcuts, this implementation targets Windows only; porting it to other systems is mostly a matter of changing a few key names, which I leave to the reader.

## The code

```go
package main

import (
	"flag"
	"fmt"
	"os"
	"runtime"

	"github.com/go-vgo/robotgo"
	hook "github.com/robotn/gohook"
)

var (
	hookKey   = flag.String("k", "space", "custom hotkey, default: space")
	mode      = flag.Int("m", 1, "run mode: 1, 2, 3;\n1. close app and window;\n2. switch window only.\ndefault: 1")
	direction = flag.String("d", "left", "window switch direction: left, right. default: left")
	needClose = flag.Bool("c", true, "exit the program after triggering the hotkey. default: true")
)

func main() {
	if runtime.GOOS != "windows" {
		fmt.Println("unsupported operating system")
		return
	}
	flag.Usage = func() {
		fmt.Println("usage: ./moyu -m [mode] -k [key] -d [direction] -c [close]")
		fmt.Println("mode int \n\trun mode: 1, 2;\n\t1. close app and window;\n\t2. close app and switch;\n\t3. switch window only.\n\tdefault: 1")
		fmt.Println("key string \n\tcustom hotkey, default: space")
		fmt.Println("direction string \n\twindow switch direction: left, right. default: left")
		fmt.Println("close bool \n\texit the program after triggering the hotkey. default: true")
	}
	flag.Parse()
	hook.Register(hook.KeyDown, []string{*hookKey}, func(e hook.Event) {
		triggerShortcut()
	})
	hook.Register(hook.KeyDown, []string{"esc"}, func(e hook.Event) {
		os.Exit(0)
	})
	s := hook.Start()
	fmt.Println("program started")
	<-hook.Process(s)
}

func onlyChangeWindow(direction string) {
	robotgo.KeyTap(direction, "ctrl", "cmd")
}

func closeAppAndWindow() {
	robotgo.KeyTap("f4", "alt")
	robotgo.KeyTap("f4", "ctrl", "cmd")
}

// Trigger the configured shortcut combination
func triggerShortcut() {
	robotgo.KeyUp(*hookKey)
	switch *mode {
	case 1:
		closeAppAndWindow()
	case 2:
		onlyChangeWindow(*direction)
	}
	if *needClose {
		os.Exit(0)
	}
}
```

## Notes

### Usage

`./moyu -m [mode] -k [key] -d [direction] -c [close]`

#### mode int

Run mode: `1, 2`;

1. Close the current app and window;
2. Switch windows only.

Default: `1`.

#### key string

Custom hotkey, default: `space`.

Other key names follow `robotgo`'s definitions:

```go
const (
	// KeyA define key "a"
	KeyA = "a"
	KeyB = "b"
	KeyC = "c"
	KeyD = "d"
	KeyE = "e"
	KeyF = "f"
	KeyG = "g"
	KeyH = "h"
	KeyI = "i"
	KeyJ = "j"
	KeyK = "k"
	KeyL = "l"
	KeyM = "m"
	KeyN = "n"
	KeyO = "o"
	KeyP = "p"
	KeyQ = "q"
	KeyR = "r"
	KeyS = "s"
	KeyT = "t"
	KeyU = "u"
	KeyV = "v"
	KeyW = "w"
	KeyX = "x"
	KeyY = "y"
	KeyZ = "z"
	//
	CapA = "A"
	CapB = "B"
	CapC = "C"
	CapD = "D"
	CapE = "E"
	CapF = "F"
	CapG = "G"
	CapH = "H"
	CapI = "I"
	CapJ = "J"
	CapK = "K"
	CapL = "L"
	CapM = "M"
	CapN = "N"
	CapO = "O"
	CapP = "P"
	CapQ = "Q"
	CapR = "R"
	CapS = "S"
	CapT = "T"
	CapU = "U"
	CapV = "V"
	CapW = "W"
	CapX = "X"
	CapY = "Y"
	CapZ = "Z"
	//
	Key0 = "0"
	Key1 = "1"
	Key2 = "2"
	Key3 = "3"
	Key4 = "4"
	Key5 = "5"
	Key6 = "6"
	Key7 = "7"
	Key8 = "8"
	Key9 = "9"

	// Backspace backspace key string
	Backspace = "backspace"
	Delete    = "delete"
	Enter     = "enter"
	Tab       = "tab"
	Esc       = "esc"
	Escape    = "escape"
	Up        = "up"    // Up arrow key
	Down      = "down"  // Down arrow key
	Right     = "right" // Right arrow key
	Left      = "left"  // Left arrow key
	Home      = "home"
	End       = "end"
	Pageup    = "pageup"
	Pagedown  = "pagedown"

	F1  = "f1"
	F2  = "f2"
	F3  = "f3"
	F4  = "f4"
	F5  = "f5"
	F6  = "f6"
	F7  = "f7"
	F8  = "f8"
	F9  = "f9"
	F10 = "f10"
	F11 = "f11"
	F12 = "f12"
	F13 = "f13"
	F14 = "f14"
	F15 = "f15"
	F16 = "f16"
	F17 = "f17"
	F18 = "f18"
	F19 = "f19"
	F20 = "f20"
	F21 = "f21"
	F22 = "f22"
	F23 = "f23"
	F24 = "f24"

	Cmd  = "cmd"  // is the "win" key for windows
	Lcmd = "lcmd" // left command
	Rcmd = "rcmd" // right command
	// "command"
	Alt     = "alt"
	Lalt    = "lalt" // left alt
	Ralt    = "ralt" // right alt
	Ctrl    = "ctrl"
	Lctrl   = "lctrl" // left ctrl
	Rctrl   = "rctrl" // right ctrl
	Control = "control"
	Shift   = "shift"
	Lshift  = "lshift" // left shift
	Rshift  = "rshift" // right shift
	// "right_shift"
	Capslock    = "capslock"
	Space       = "space"
	Print       = "print"
	Printscreen = "printscreen" // No Mac support
	Insert      = "insert"
	Menu        = "menu" // Windows only

	AudioMute    = "audio_mute"     // Mute the volume
	AudioVolDown = "audio_vol_down" // Lower the volume
	AudioVolUp   = "audio_vol_up"   // Increase the volume
	AudioPlay    = "audio_play"
	AudioStop    = "audio_stop"
	AudioPause   = "audio_pause"
	AudioPrev    = "audio_prev"    // Previous Track
	AudioNext    = "audio_next"    // Next Track
	AudioRewind  = "audio_rewind"  // Linux only
	AudioForward = "audio_forward" // Linux only
	AudioRepeat  = "audio_repeat"  //  Linux only
	AudioRandom  = "audio_random"  //  Linux only

	Num0    = "num0" // numpad 0
	Num1    = "num1"
	Num2    = "num2"
	Num3    = "num3"
	Num4    = "num4"
	Num5    = "num5"
	Num6    = "num6"
	Num7    = "num7"
	Num8    = "num8"
	Num9    = "num9"
	NumLock = "num_lock"

	NumDecimal = "num."
	NumPlus    = "num+"
	NumMinus   = "num-"
	NumMul     = "num*"
	NumDiv     = "num/"
	NumClear   = "num_clear"
	NumEnter   = "num_enter"
	NumEqual   = "num_equal"

	LightsMonUp     = "lights_mon_up"     // Turn up monitor brightness			No Windows support
	LightsMonDown   = "lights_mon_down"   // Turn down monitor brightness		No Windows support
	LightsKbdToggle = "lights_kbd_toggle" // Toggle keyboard backlight on/off		No Windows support
	LightsKbdUp     = "lights_kbd_up"     // Turn up keyboard backlight brightness	No Windows support
	LightsKbdDown   = "lights_kbd_down"
)
```

#### direction string

Window switch direction: `left, right`. Default: `left`.

#### close bool

Whether to exit the program after triggering the hotkey. Default: `true`.

The default settings work well with workspace 1 for work and workspace 2 running a single distraction app: pressing the hotkey closes that app and workspace 2, revealing workspace 1.

### Tips

1. The program only closes the current app, so keep just one app in your "distraction" window. **If you run several, don't use mode 1 — the other apps will move to your main workspace.**
2. Mode 1 is more thorough, suited to stretches when slacking off is no longer an option.
3. Mode 2 is better when you expect to resume shortly.
4. In my experience, the window-closing animation of mode 1 is less conspicuous than the switching animation of mode 2.
5. Keep "exit on trigger" enabled so the program won't fire accidentally while you're working in front of your boss.

## Download

Grab the [download link](https://static.likeit.dev/tools/moyu/moyu_0.1_windows_x86-64.exe).
