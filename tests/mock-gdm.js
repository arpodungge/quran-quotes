// GNOME Shell only offers a lock screen when GDM answers on the system bus.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const xml = `<node><interface name="org.gnome.DisplayManager.Manager">
  <property name="Version" type="s" access="read"/></interface></node>`;
Gio.bus_own_name(Gio.BusType.SYSTEM, 'org.gnome.DisplayManager', Gio.BusNameOwnerFlags.NONE,
    connection => Gio.DBusExportedObject.wrapJSObject(xml, {Version: '51.0'})
        .export(connection, '/org/gnome/DisplayManager/Manager'), null, null);
new GLib.MainLoop(null, false).run();
