"""
Mixamo FBX -> a single GLB carrying one skeleton, one mesh, and every clip.

Run headless:

    "/Applications/Blender 2.app/Contents/MacOS/Blender" --background \
        --python pipeline/src/characters/convert-character.py -- \
        --rig  "Animations/Basic Male Locomotion Pack/untitled.fbx" \
        --clips "Animations/Basic Male Locomotion Pack" \
        --out  "public/models/character-male.glb"

Why one file rather than one per clip: every clip shares the same 41-bone
mixamorig skeleton, so a per-clip export would repeat the skeleton definition
dozens of times and force dozens of round trips at load. One GLB is one fetch.

Mixamo exports each animation with its own armature. This script retargets every
imported action onto the rig's armature -- safe because the bone names are
identical across all packs -- then drops the spare armatures and exports the
actions as separate glTF animations.
"""

import argparse
import os
import re
import sys

import bpy
from mathutils import Vector

# Mixamo names bones "mixamorig:Hips". Some exporters sanitise the colon to an
# underscore, which makes clips fail to bind with no error at all. Normalising to
# the colon form here means the runtime can assert on one spelling.
BONE_PREFIX = "mixamorig:"

# Blender's FBX importer already converts Mixamo's centimetres to metres. It does
# NOT fix authoring scale: this source model measures 3.83 m head to heel, roughly
# twice human size. Normalising here rather than in the runtime keeps the rule that
# a unit conversion happens once, in the pipeline — the engine may assume any
# character GLB is already metres-true.
DEFAULT_TARGET_HEIGHT_M = 1.8

# Clips excluded by design, not by accident. See docs/GAMEPLAY.md.
EXCLUDED = {
    "drunk walk backwards",
    "drunk run backward",
    "run backward arc right",
    "backward walking turn",
}


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--rig", required=True, help="FBX holding the skinned, rigged mesh")
    parser.add_argument("--clips", required=True, help="Directory of animation-only FBX")
    parser.add_argument("--out", required=True, help="Destination .glb")
    parser.add_argument(
        "--extra-clips",
        nargs="*",
        default=[],
        help="Additional clip directories merged into the same file",
    )
    parser.add_argument(
        "--clips-only",
        action="store_true",
        help="Drop the mesh and export the skeleton plus clips. Used for the drunk set, "
        "which is lazy-loaded onto a body that is already resident.",
    )
    parser.add_argument(
        "--target-height",
        type=float,
        default=DEFAULT_TARGET_HEIGHT_M,
        help="Normalised standing height in metres (0 disables normalisation)",
    )
    return parser.parse_args(argv)


def measure_height_m(objects):
    """World-space height of the skinned mesh, in whatever unit the scene is in."""
    lo, hi = None, None
    for obj in objects:
        if obj.type != "MESH":
            continue
        for corner in obj.bound_box:
            z = (obj.matrix_world @ Vector(corner)).z
            lo = z if lo is None else min(lo, z)
            hi = z if hi is None else max(hi, z)
    if lo is None:
        return None
    return hi - lo


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_fbx(path):
    """Imports one FBX and returns the objects it added."""
    before = set(bpy.data.objects)
    # automatic_bone_orientation MUST stay off. It rewrites each bone's rest orientation
    # using a child-position heuristic, and an action's F-curves are rotations relative to
    # that rest orientation. Clips are imported as separate armatures and their actions
    # copied onto the rig, so the two only agree if every file keeps the orientations
    # Mixamo authored. With it on, the elbows invert and hands cross the body.
    bpy.ops.import_scene.fbx(filepath=path, automatic_bone_orientation=False)
    return [o for o in bpy.data.objects if o not in before]


def find_armature(objects):
    for obj in objects:
        if obj.type == "ARMATURE":
            return obj
    return None


def normalise_bone_names(armature):
    renamed = 0
    for bone in armature.data.bones:
        if bone.name.startswith("mixamorig_"):
            bone.name = BONE_PREFIX + bone.name[len("mixamorig_") :]
            renamed += 1
    return renamed


def clip_name(path):
    """
    `Idle To Sprint.fbx` -> `idleToSprint`. Stable, and legal as an identifier.

    Words are split on separators *and* on internal capitals, because Mixamo is
    inconsistent about which it uses: `Rib Hit.fbx` is spaced but
    `LoopedInPlaceRunning.fbx` is not, and treating the latter as one word yields
    `loopedinplacerunning`. Splitting both ways makes the two spellings agree.
    """
    stem = os.path.splitext(os.path.basename(path))[0]
    stem = stem.replace("(2)", "alt")
    # Downloads sometimes carry a clock time to break a filename collision
    # ("LoopedInPlaceRunning 10.11.28 AM.fbx"). It is not part of the clip's identity, and
    # leaving it in produces a name with dots in it that no runtime constant can match.
    stem = re.sub(r"\s+\d{1,2}\.\d{2}\.\d{2}\s*[AaPp]\.?[Mm]\.?$", "", stem)
    words = []
    for chunk in stem.replace("_", " ").replace("-", " ").split():
        # Break before each capital that follows a lowercase letter or a digit. Runs of
        # capitals stay together, so an acronym is not shattered into single letters.
        words.extend(w for w in re.split(r"(?<=[a-z0-9])(?=[A-Z])", chunk) if w)
    if not words:
        return "clip"
    head = words[0].lower()
    tail = "".join(w[:1].upper() + w[1:].lower() for w in words[1:])
    return head + tail


def retarget_and_bake(rig, source, name):
    """
    Bakes `source`'s current action onto `rig`, through world space.

    The rigged body rests in an A-pose and the animation exports rest in a T-pose. An
    action's F-curves are rotations *relative to the rest pose*, so assigning a T-pose
    action to an A-pose armature adds the difference between the two into every frame —
    which reads as the arms being stuck out sideways.

    Constraints sidestep the whole problem: Copy Rotation in world space says "point this
    bone where that bone points" regardless of either rest pose, and `visual_keying` bakes
    the resulting world pose back down into local channels. The bone hierarchies are
    identical and the limb lengths match to 0.01 units, so rotations alone reproduce the
    pose; only the root also needs its location copied, for the vertical bob.

    ## Root motion is stripped, deliberately

    The root's location is copied on the vertical axis only. Blender is Z-up and the
    constraint works in world space, so `use_x`/`use_y` off is exactly "stay where you are
    horizontally, follow the bob" — no reasoning about which bone-local axis happens to point
    up, which is what makes zeroing the baked F-curves afterwards fragile.

    The engine is authoritative for horizontal position: the controller integrates a heading
    and a speed and writes the character's x/z every frame. A clip that *also* translates
    therefore does not move the character, it moves the mesh away from him, and then snaps it
    back when the clip loops or ends. `RunningJump` carried 3.19 m of it and `exitingCar`
    1.75 m; `enteringCar`'s 13.3 m is why that clip was unusable and stayed unplayed. The
    vertical channel is kept because nothing in the runtime authors a crouch or a bob — the
    controller's `y` is a ballistic arc and the clip's is the body moving over it.
    """
    for bone in rig.pose.bones:
        if bone.name not in source.pose.bones:
            continue
        rotation = bone.constraints.new("COPY_ROTATION")
        rotation.target = source
        rotation.subtarget = bone.name
        if bone.parent is None:
            location = bone.constraints.new("COPY_LOCATION")
            location.target = source
            location.subtarget = bone.name
            location.use_x = False
            location.use_y = False

    start, end = (int(round(v)) for v in source.animation_data.action.frame_range)
    scene = bpy.context.scene
    scene.frame_start, scene.frame_end = start, end

    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.select_all(action="SELECT")
    bpy.ops.nla.bake(
        frame_start=start,
        frame_end=end,
        step=1,
        only_selected=False,
        visual_keying=True,
        clear_constraints=True,
        clear_parents=False,
        use_current_action=False,
        bake_types={"POSE"},
    )
    bpy.ops.object.mode_set(mode="OBJECT")

    baked = rig.animation_data.action
    baked.name = name
    baked.use_fake_user = True  # survives the action slot being cleared below
    # Cleared so the next bake starts from a clean slot rather than layering onto this one.
    rig.animation_data.action = None
    return baked


def main():
    args = parse_args()
    reset_scene()

    rig_objects = import_fbx(args.rig)
    armature = find_armature(rig_objects)
    if armature is None:
        sys.exit(f"No armature in rig file: {args.rig}")

    renamed = normalise_bone_names(armature)
    if renamed:
        print(f"normalised {renamed} sanitised bone names to '{BONE_PREFIX}'")

    bone_count = len(armature.data.bones)
    source_height_m = measure_height_m(rig_objects)
    print(f"rig: {armature.name}, {bone_count} bones, {source_height_m:.3f} m as authored")

    # The rig file arrives with whatever action Mixamo bundled; the clips below
    # are the real animation set, so drop it to avoid an unnamed duplicate.
    if armature.animation_data is not None:
        armature.animation_data.action = None

    directories = [args.clips, *args.extra_clips]
    kept = []
    skipped = []

    for directory in directories:
        if not os.path.isdir(directory):
            sys.exit(f"Not a directory: {directory}")
        for entry in sorted(os.listdir(directory)):
            if not entry.lower().endswith(".fbx"):
                continue
            stem = os.path.splitext(entry)[0].lower()
            # `untitled` is the rigged body, not a clip; the base models are unrigged.
            if stem in EXCLUDED or "untitled" in stem or "basemodel" in stem:
                skipped.append(entry)
                continue

            path = os.path.join(directory, entry)
            added = import_fbx(path)
            source = find_armature(added)
            if source is None or source.animation_data is None:
                skipped.append(f"{entry} (no animation)")
                for obj in added:
                    bpy.data.objects.remove(obj, do_unlink=True)
                continue

            action = source.animation_data.action
            if action is None:
                skipped.append(f"{entry} (no action)")
            else:
                normalise_bone_names(source)
                baked = retarget_and_bake(armature, source, clip_name(entry))
                kept.append(baked.name)

            # Everything the clip file brought with it is redundant once the pose is
            # baked: its armature duplicates the rig, and clips exported "with skin"
            # carry a whole second mesh.
            for obj in added:
                bpy.data.objects.remove(obj, do_unlink=True)
            if action is not None:
                bpy.data.actions.remove(action)

    if not kept:
        sys.exit("No clips imported — nothing to export.")

    # Bind every surviving action to the one armature so the exporter emits them
    # all against a single skeleton.
    if armature.animation_data is None:
        armature.animation_data_create()

    # Scaling the armature object rather than applying the transform is deliberate:
    # bone translation keyframes are expressed in bone-local units, so they scale with
    # the node for free. Baking the transform into the rest pose would leave every
    # action's root motion at the old scale and make the character skate.
    if args.target_height > 0 and source_height_m:
        factor = args.target_height / source_height_m
        armature.scale = tuple(s * factor for s in armature.scale)
        print(
            f"normalised {source_height_m:.3f} m -> {args.target_height:.3f} m "
            f"(x{factor:.4f})"
        )
    bpy.context.view_layer.update()

    # Done after normalisation, which needs the mesh to measure against.
    # The rig FBX carries its own bundled action ("Armature|mixamo.com|Layer0"). Clearing
    # the armature's action slot does not delete the datablock, and ACTIONS mode exports
    # every action that still exists — so it has to go, or it ships as a 29th clip the
    # runtime has no name for.
    kept_names = set(kept)
    for action in list(bpy.data.actions):
        if action.name not in kept_names:
            bpy.data.actions.remove(action)

    if args.clips_only:
        for obj in [o for o in bpy.data.objects if o.type == "MESH"]:
            bpy.data.objects.remove(obj, do_unlink=True)

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)

    bpy.ops.export_scene.gltf(
        filepath=args.out,
        export_format="GLB",
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_bake_animation=True,
        export_optimize_animation_size=True,
        export_yup=True,
        export_apply=True,
        export_skins=True,
        export_morph=False,
        export_cameras=False,
        export_lights=False,
    )

    size_kb = os.path.getsize(args.out) / 1024
    print(f"\nwrote {args.out} ({size_kb:.0f} KB)")
    print(f"bones: {bone_count}")
    print(f"clips ({len(kept)}): {', '.join(sorted(kept))}")
    if skipped:
        print(f"skipped ({len(skipped)}): {', '.join(skipped)}")


if __name__ == "__main__":
    main()
